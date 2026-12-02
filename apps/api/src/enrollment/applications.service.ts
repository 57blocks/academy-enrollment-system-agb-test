import { Prisma } from "@prisma/client";
import { AppError, COPY, effectiveStatus, parseBody, uuid, assertTransition } from "@enrollment/shared";
import { z } from "zod";
import { recordAudit } from "../audit/audit.service";
import { prisma, transaction, type Tx } from "../platform/db";
import { pageOf, parsePage } from "../platform/pagination";
import { lockCycle } from "../cycles/cycles.service";
import { availableSeatsMap } from "./seats";

const include = { offering: { include: { discipline: true } }, cycle: true } satisfies Prisma.ApplicationInclude;
type AppFull = Prisma.ApplicationGetPayload<{ include: typeof include }>;

/** The student-facing shape: no seat counts, no rank (AC-064). */
export const applicationBody = (a: AppFull) => ({
  id: a.id,
  offeringId: a.offeringId,
  disciplineCode: a.offering.discipline.code,
  disciplineName: a.offering.discipline.name,
  academicPeriod: a.offering.academicPeriod,
  sectionCode: a.offering.sectionCode,
  cycleId: a.cycleId,
  cycleNumber: a.cycle.cycleNumber,
  submittedAt: a.submittedAt.toISOString(),
  status: effectiveStatus(a.status, a.cycle.status),
  reason: a.reason,
});

const notFound = () => new AppError(404, "NOT_FOUND", COPY.notFound);
const notOpen = () => new AppError(409, "CYCLE_NOT_OPEN", COPY.notOpen);
const duplicate = () => new AppError(409, "DUPLICATE_APPLICATION", COPY.duplicateApplication, [{ field: "offeringId", message: COPY.duplicateApplication }]);

async function loadOwn(db: Tx | typeof prisma, studentId: string, id: string): Promise<AppFull> {
  const a = await db.application.findFirst({ where: { id, studentId }, include });
  if (!a) throw notFound();
  return a;
}

export async function listMine(studentId: string, query: Record<string, unknown>) {
  const p = parsePage(query);
  const [rows, total] = await Promise.all([
    prisma.application.findMany({ where: { studentId }, orderBy: [{ submittedAt: "desc" }, { id: "desc" }], skip: p.skip, take: p.take, include }),
    prisma.application.count({ where: { studentId } }),
  ]);
  return pageOf(rows.map(applicationBody), total, p);
}

export async function getMine(studentId: string, id: string) {
  return applicationBody(await loadOwn(prisma, studentId, id));
}

export async function apply(studentId: string, raw: unknown) {
  const { offeringId } = parseBody(z.object({ offeringId: uuid("Select an offering.") }), raw);
  try {
    const id = await transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM offerings WHERE id = ${offeringId} FOR SHARE`; // blocks a concurrent period/discipline move
      const offering = await tx.offering.findUnique({ where: { id: offeringId } });
      if (!offering) throw notFound();
      // The cycle that takes applications for this offering's period is the Open one (Q-003).
      const open = await tx.enrollmentCycle.findFirst({ where: { academicPeriod: offering.academicPeriod, status: "open_for_applications" }, orderBy: { cycleNumber: "asc" } });
      if (!open) throw notOpen();
      const cycle = await lockCycle(tx, open.id); // a concurrent "close" waits for us; if it won, we see it closed
      if (cycle.status !== "open_for_applications") throw notOpen();

      const enrolledBefore = await tx.application.count({ where: { studentId, offeringId, status: "enrolled" } });
      if (enrolledBefore > 0) throw new AppError(409, "ALREADY_ENROLLED", COPY.alreadyEnrolled, [{ field: "offeringId", message: COPY.alreadyEnrolled }]);
      if (await tx.application.findFirst({ where: { studentId, offeringId, cycleId: cycle.id, status: "submitted" } })) throw duplicate();

      const created = await tx.application.create({ data: { studentId, offeringId, cycleId: cycle.id } });
      const student = await tx.user.findUniqueOrThrow({ where: { id: studentId } });
      const d = await tx.discipline.findUniqueOrThrow({ where: { id: offering.disciplineId } });
      await recordAudit(tx, {
        actorUserId: studentId, actionType: "application_submitted", objectType: "application", objectId: created.id,
        after: { offeringId, cycleId: cycle.id }, summary: `${student.name} applied to ${d.code}-${offering.sectionCode} (${offering.academicPeriod}, cycle ${cycle.cycleNumber})`,
      });
      return created.id;
    });
    return await getMine(studentId, id);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw duplicate();
    throw e;
  }
}

export async function cancel(studentId: string, id: string) {
  await transaction(async (tx) => {
    const first = await loadOwn(tx, studentId, id);
    const cycle = await lockCycle(tx, first.cycleId);
    // Re-read under the cycle lock: a concurrent cancel may have won while we waited.
    const own = await loadOwn(tx, studentId, id);
    if (own.status === "canceled") return; // idempotent: same record, no new audit entry (AC-019)
    if (cycle.status !== "open_for_applications" || own.status !== "submitted") throw notOpen();
    assertTransition("application", own.status, "canceled");
    const who = await tx.user.findUniqueOrThrow({ where: { id: studentId } });
    await tx.application.update({ where: { id }, data: { status: "canceled", canceledAt: new Date() } });
    await recordAudit(tx, {
      actorUserId: studentId, actionType: "application_canceled", objectType: "application", objectId: id,
      before: "submitted", after: "canceled", summary: `${who.name} canceled the application to ${own.offering.discipline.code}-${own.offering.sectionCode} (${own.offering.academicPeriod})`,
    });
  });
  return getMine(studentId, id);
}

/** GET /api/student/offerings: offerings of every open cycle's period that still have seats (Q-022). */
export async function browseOfferings(studentId: string) {
  const cycles = await prisma.enrollmentCycle.findMany({ where: { status: "open_for_applications" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  if (!cycles.length) return { cycle: null, cycles: [], items: [] };
  const profile = await prisma.academicProfile.findUnique({ where: { studentId }, include: { completedDisciplines: true } });
  const completed = new Set(profile?.completedDisciplines.map((d) => d.disciplineId));
  const enrolledIds = new Set(
    (await prisma.application.findMany({ where: { studentId, status: "enrolled" }, select: { offeringId: true } })).map((a) => a.offeringId),
  );
  const items = [];
  for (const cycle of cycles) {
    const seats = await availableSeatsMap(prisma, cycle.id);
    const offerings = await prisma.offering.findMany({
      where: { academicPeriod: cycle.academicPeriod, id: { in: [...seats].filter(([, n]) => n > 0).map(([id]) => id) } },
      include: { discipline: { include: { prerequisites: { include: { prerequisite: true } } } } },
      orderBy: [{ discipline: { codeKey: "asc" } }, { sectionCode: "asc" }],
    });
    // Only an active application counts as "applied"; a canceled one can be re-submitted.
    const mine = await prisma.application.findMany({ where: { studentId, cycleId: cycle.id, status: "submitted", offeringId: { in: offerings.map((o) => o.id) } }, orderBy: { submittedAt: "desc" } });
    for (const o of offerings) {
      const own = mine.find((m) => m.offeringId === o.id);
      items.push({
        id: o.id,
        disciplineCode: o.discipline.code,
        disciplineName: o.discipline.name,
        academicPeriod: o.academicPeriod,
        sectionCode: o.sectionCode,
        cycleId: cycle.id,
        cycleNumber: cycle.cycleNumber,
        prerequisites: o.discipline.prerequisites.map((p) => ({ code: p.prerequisite.code, name: p.prerequisite.name })),
        eligibility: eligibilityOf(profile, completed, o.discipline.prerequisites.map((p) => p.prerequisiteId)),
        alreadyEnrolled: enrolledIds.has(o.id), // enrolled by an earlier published cycle (Q-009)
        myApplication: own ? { id: own.id, status: effectiveStatus(own.status, cycle.status) } : null,
      });
    }
  }
  // `cycle` stays the first open cycle (contract); `cycles` lists every open one — each offering row names its own period and cycle.
  return { cycle: cycleSummary(cycles[0]), cycles: cycles.map(cycleSummary), items };
}

export type Eligibility = "eligible" | "prerequisite_not_completed" | "academic_data_unresolved";

/** The eligibility summary shown on Available Offerings (same rule the decision run applies, Q-012: direct prerequisites only). */
function eligibilityOf(
  profile: { reviewStatus: string; completedCredits: number | null; gradeAverage: unknown } | null,
  completed: Set<string>,
  prerequisiteIds: string[],
): Eligibility {
  if (!profile || profile.reviewStatus !== "complete" || profile.completedCredits === null || profile.gradeAverage === null) return "academic_data_unresolved";
  return prerequisiteIds.every((id) => completed.has(id)) ? "eligible" : "prerequisite_not_completed";
}

const cycleSummary = (c: { id: string; cycleNumber: number; academicPeriod?: string; status: string; applicationStartAt: Date; applicationEndAt: Date }) => ({
  id: c.id,
  cycleNumber: c.cycleNumber,
  ...(c.academicPeriod !== undefined ? { academicPeriod: c.academicPeriod } : {}),
  status: c.status,
  applicationStartAt: c.applicationStartAt.toISOString(),
  applicationEndAt: c.applicationEndAt.toISOString(),
});

export async function offeringDetail(studentId: string, offeringId: string) {
  const o = await prisma.offering.findUnique({
    where: { id: offeringId },
    include: { discipline: { include: { prerequisites: { include: { prerequisite: true } } } } },
  });
  if (!o) throw notFound();
  const cycles = await prisma.enrollmentCycle.findMany({ where: { academicPeriod: o.academicPeriod }, orderBy: { cycleNumber: "asc" } });
  const cycle = cycles.find((c) => c.status === "open_for_applications") ?? [...cycles].reverse()[0] ?? null;
  const mine = cycle ? await prisma.application.findFirst({ where: { studentId, offeringId, cycleId: cycle.id }, orderBy: { submittedAt: "desc" } }) : null;
  const enrolled = (await prisma.application.count({ where: { studentId, offeringId, status: "enrolled" } })) > 0;
  const canApply = !!cycle && cycle.status === "open_for_applications" && !enrolled && !(mine && mine.status === "submitted");
  return {
    id: o.id,
    disciplineCode: o.discipline.code,
    disciplineName: o.discipline.name,
    academicPeriod: o.academicPeriod,
    sectionCode: o.sectionCode,
    prerequisites: o.discipline.prerequisites.map((p) => ({ code: p.prerequisite.code, name: p.prerequisite.name })),
    cycle: cycle ? cycleSummary(cycle) : null,
    canApply,
    // Enrolled by an earlier published cycle of the period (Q-009): the detail says so instead of "not open".
    alreadyEnrolled: enrolled,
    myApplication: mine && cycle ? { id: mine.id, status: effectiveStatus(mine.status, cycle.status) } : null,
  };
}

/** GET /api/cycles/:cycleId/applications — what the Secretary sees of a cycle's applications, before and after a decision run. */
export async function listCycleApplications(cycleId: string, query: Record<string, unknown>) {
  const cycle = await prisma.enrollmentCycle.findUnique({ where: { id: cycleId } });
  if (!cycle) throw notFound();
  const p = parsePage(query);
  const [rows, total] = await Promise.all([
    prisma.application.findMany({
      where: { cycleId },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      skip: p.skip,
      take: p.take,
      include: { student: true, offering: { include: { discipline: true } } },
    }),
    prisma.application.count({ where: { cycleId } }),
  ]);
  return pageOf(
    rows.map((a) => ({
      id: a.id,
      studentId: a.studentId,
      studentName: a.student.name,
      offeringId: a.offeringId,
      disciplineCode: a.offering.discipline.code,
      disciplineName: a.offering.discipline.name,
      sectionCode: a.offering.sectionCode,
      submittedAt: a.submittedAt.toISOString(),
      status: effectiveStatus(a.status, cycle.status),
      reason: a.reason,
    })),
    total,
    p,
  );
}
