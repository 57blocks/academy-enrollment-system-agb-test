import { Prisma, type EnrollmentCycle } from "@prisma/client";
import { AppError, COPY, assertTransition, cycleCreateSchema, cycleStatusSchema, cycleUpdateSchema, parseBody } from "@enrollment/shared";
import { cycleValidation } from "@enrollment/shared";
import { prisma, transaction, type Db, type Tx } from "../platform/db";
import { assertNotLocked } from "../platform/edit-lock";
import { pageOf, parsePage } from "../platform/pagination";

export const cycleBody = (c: EnrollmentCycle, hasUnpublishedResults = false) => ({
  id: c.id,
  cycleNumber: c.cycleNumber,
  academicPeriod: c.academicPeriod,
  applicationStartAt: c.applicationStartAt.toISOString(),
  applicationEndAt: c.applicationEndAt.toISOString(),
  decisionActionDate: c.decisionActionDate?.toISOString() ?? null,
  status: c.status,
  /** A completed, not yet published decision run exists: the next action of a Closed cycle is Publish, not Run Decision. */
  hasUnpublishedResults,
});

/** The ids (among `cycleIds`) that have a completed unpublished decision run. */
async function withUnpublishedResults(db: Db, cycleIds: string[]): Promise<Set<string>> {
  if (!cycleIds.length) return new Set();
  const runs = await db.decisionRun.findMany({ where: { cycleId: { in: cycleIds }, status: "completed_unpublished" }, select: { cycleId: true } });
  return new Set(runs.map((r) => r.cycleId));
}

const taken = () => new AppError(409, "CYCLE_NUMBER_TAKEN", COPY.cycleNumberTaken, [{ field: "cycleNumber", message: COPY.cycleNumberTaken }]);
const notFound = () => new AppError(404, "NOT_FOUND", COPY.notFound);

/** Row-locks the cycle for the rest of the transaction (serialises close/apply/publish/run on one cycle). */
export async function lockCycle(tx: Tx, id: string): Promise<EnrollmentCycle> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM enrollment_cycles WHERE id = ${id} FOR UPDATE`;
  if (!rows.length) throw notFound();
  return tx.enrollmentCycle.findUniqueOrThrow({ where: { id } });
}

export async function createCycle(raw: unknown) {
  const body = parseBody(cycleCreateSchema, raw);
  try {
    const created = await transaction(async (tx) => {
      await assertNotLocked(tx);
      if (await tx.enrollmentCycle.findUnique({ where: { academicPeriod_cycleNumber: { academicPeriod: body.academicPeriod, cycleNumber: body.cycleNumber } } })) throw taken();
      return tx.enrollmentCycle.create({
        data: {
          cycleNumber: body.cycleNumber,
          academicPeriod: body.academicPeriod,
          applicationStartAt: new Date(body.applicationStartAt),
          applicationEndAt: new Date(body.applicationEndAt),
          decisionActionDate: body.decisionActionDate ? new Date(body.decisionActionDate) : null,
        },
      });
    });
    return cycleBody(created);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw taken();
    throw e;
  }
}

export async function getCycle(id: string) {
  const c = await prisma.enrollmentCycle.findUnique({ where: { id } });
  if (!c) throw notFound();
  return cycleBody(c, (await withUnpublishedResults(prisma, [id])).has(id));
}

export async function listCycles(query: Record<string, unknown>) {
  const p = parsePage(query);
  const [rows, total] = await Promise.all([
    prisma.enrollmentCycle.findMany({ orderBy: [{ academicPeriod: "asc" }, { cycleNumber: "asc" }], skip: p.skip, take: p.take }),
    prisma.enrollmentCycle.count(),
  ]);
  const ready = await withUnpublishedResults(prisma, rows.map((c) => c.id));
  return pageOf(rows.map((c) => cycleBody(c, ready.has(c.id))), total, p);
}

export async function updateCycle(id: string, raw: unknown) {
  const body = parseBody(cycleUpdateSchema, raw);
  try {
    const updated = await transaction(async (tx) => {
      await assertNotLocked(tx);
      const current = await lockCycle(tx, id);
      if (current.status !== "draft_setup") {
        throw new AppError(409, "CYCLE_NOT_EDITABLE", "This cycle can no longer be edited.");
      }
      const start = body.applicationStartAt ? new Date(body.applicationStartAt) : current.applicationStartAt;
      const end = body.applicationEndAt ? new Date(body.applicationEndAt) : current.applicationEndAt;
      if (end <= start) throw new AppError(400, "VALIDATION_ERROR", cycleValidation.MSG.endAfterStart, [{ field: "applicationEndAt", message: cycleValidation.MSG.endAfterStart }]);
      const number = body.cycleNumber ?? current.cycleNumber;
      const period = body.academicPeriod ?? current.academicPeriod;
      const clash = await tx.enrollmentCycle.findUnique({ where: { academicPeriod_cycleNumber: { academicPeriod: period, cycleNumber: number } } });
      if (clash && clash.id !== id) throw taken();
      return tx.enrollmentCycle.update({
        where: { id },
        data: {
          cycleNumber: number,
          academicPeriod: period,
          applicationStartAt: start,
          applicationEndAt: end,
          ...(body.decisionActionDate !== undefined ? { decisionActionDate: body.decisionActionDate ? new Date(body.decisionActionDate) : null } : {}),
        },
      });
    });
    return getCycle(updated.id);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw taken();
    throw e;
  }
}

/** Secretary opens or closes a cycle by hand (Q-003, Q-029). */
export async function changeCycleStatus(id: string, raw: unknown) {
  const { status } = parseBody(cycleStatusSchema, raw);
  const updated = await transaction(async (tx) => {
    await assertNotLocked(tx);
    const current = await lockCycle(tx, id);
    assertTransition("cycle", current.status, status);
    if (status === "open_for_applications") {
      if ((await tx.offering.count({ where: { academicPeriod: current.academicPeriod } })) === 0) {
        throw new AppError(409, "NO_OFFERINGS", COPY.noOfferings);
      }
      if (current.cycleNumber > 1) {
        const previous = await tx.enrollmentCycle.findUnique({ where: { academicPeriod_cycleNumber: { academicPeriod: current.academicPeriod, cycleNumber: current.cycleNumber - 1 } } });
        if (!previous || previous.status !== "results_published") throw new AppError(409, "PREVIOUS_CYCLE_NOT_PUBLISHED", COPY.previousNotPublished);
      }
    }
    return tx.enrollmentCycle.update({ where: { id }, data: { status } });
  });
  return getCycle(updated.id);
}
