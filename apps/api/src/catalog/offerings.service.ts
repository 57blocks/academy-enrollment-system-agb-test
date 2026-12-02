import { Prisma } from "@prisma/client";
import { AppError, COPY, catalogValidation, offeringCreateSchema, offeringUpdateSchema, parseBody } from "@enrollment/shared";
import { recordAudit } from "../audit/audit.service";
import { prisma, transaction } from "../platform/db";
import { assertNotLocked } from "../platform/edit-lock";
import { pageOf, parsePage } from "../platform/pagination";

const { MSG } = catalogValidation;
type OfferingFull = Prisma.OfferingGetPayload<{ include: { discipline: true } }>;
export const offeringBody = (o: OfferingFull) => ({
  id: o.id,
  disciplineId: o.disciplineId,
  disciplineCode: o.discipline.code,
  disciplineName: o.discipline.name,
  academicPeriod: o.academicPeriod,
  sectionCode: o.sectionCode,
  seatCapacity: o.seatCapacity,
});

const exists = () => new AppError(409, "OFFERING_EXISTS", COPY.offeringExists, [{ field: "sectionCode", message: COPY.offeringExists }]);
const noDiscipline = () => new AppError(400, "VALIDATION_ERROR", MSG.discipline, [{ field: "disciplineId", message: MSG.discipline }]);

export async function createOffering(raw: unknown) {
  const body = parseBody(offeringCreateSchema, raw);
  try {
    const id = await transaction(async (tx) => {
      await assertNotLocked(tx);
      if (!(await tx.discipline.findUnique({ where: { id: body.disciplineId } }))) throw noDiscipline();
      const clash = await tx.offering.findUnique({
        where: { disciplineId_academicPeriod_sectionCode: { disciplineId: body.disciplineId, academicPeriod: body.academicPeriod, sectionCode: body.sectionCode } },
      });
      if (clash) throw exists();
      return (await tx.offering.create({ data: body })).id;
    });
    return getOffering(id);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw exists();
    throw e;
  }
}

export async function getOffering(id: string) {
  const o = await prisma.offering.findUnique({ where: { id }, include: { discipline: true } });
  if (!o) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  return offeringBody(o);
}

export async function updateOffering(actorId: string, id: string, raw: unknown) {
  const body = parseBody(offeringUpdateSchema, raw);
  try {
    await transaction(async (tx) => {
      await assertNotLocked(tx);
      // Row lock: a concurrent application insert (its FK takes a KEY SHARE lock on this row) either
      // commits before the check below or waits until this transaction ends.
      await tx.$queryRaw`SELECT id FROM offerings WHERE id = ${id} FOR UPDATE`;
      const current = await tx.offering.findUnique({ where: { id }, include: { discipline: true } });
      if (!current) throw new AppError(404, "NOT_FOUND", COPY.notFound);
      const moves = (body.academicPeriod !== undefined && body.academicPeriod !== current.academicPeriod) || (body.disciplineId !== undefined && body.disciplineId !== current.disciplineId);
      if (moves && (await tx.application.count({ where: { offeringId: id } })) > 0) {
        // Q-004: a cycle covers the offerings of its period; moving an offering that already has applications would orphan them.
        throw new AppError(409, "OFFERING_IN_USE", "This offering already has applications, so its discipline and academic period can no longer change.");
      }
      const identityChanged =
        (body.disciplineId !== undefined && body.disciplineId !== current.disciplineId) ||
        (body.academicPeriod !== undefined && body.academicPeriod !== current.academicPeriod) ||
        (body.sectionCode !== undefined && body.sectionCode !== current.sectionCode);
      if (identityChanged && (await tx.application.count({ where: { offeringId: id } })) > 0) {
        throw new AppError(409, "OFFERING_IN_USE", COPY.offeringInUse);
      }
      if (body.disciplineId && !(await tx.discipline.findUnique({ where: { id: body.disciplineId } }))) throw noDiscipline();
      const next = { ...current, ...body };
      const clash = await tx.offering.findUnique({
        where: { disciplineId_academicPeriod_sectionCode: { disciplineId: next.disciplineId, academicPeriod: next.academicPeriod, sectionCode: next.sectionCode } },
      });
      if (clash && clash.id !== id) throw exists();
      await tx.offering.update({ where: { id }, data: body });
      if (body.seatCapacity !== undefined && body.seatCapacity !== current.seatCapacity) {
        await recordAudit(tx, {
          actorUserId: actorId, actionType: "seat_capacity_changed", objectType: "offering", objectId: id,
          before: current.seatCapacity, after: body.seatCapacity,
          summary: `Seat capacity of ${current.discipline.code}-${current.sectionCode} (${current.academicPeriod}) changed ${current.seatCapacity} → ${body.seatCapacity}`,
        });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw exists();
    throw e;
  }
  return getOffering(id);
}

export async function listOfferings(query: Record<string, unknown>) {
  const p = parsePage(query);
  const period = typeof query.academicPeriod === "string" && query.academicPeriod ? query.academicPeriod : undefined;
  const where = period ? { academicPeriod: period } : {};
  const [rows, total] = await Promise.all([
    prisma.offering.findMany({ where, orderBy: [{ academicPeriod: "asc" }, { discipline: { codeKey: "asc" } }, { sectionCode: "asc" }], skip: p.skip, take: p.take, include: { discipline: true } }),
    prisma.offering.count({ where }),
  ]);
  return pageOf(rows.map(offeringBody), total, p);
}
