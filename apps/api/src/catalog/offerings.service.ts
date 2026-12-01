import { Prisma } from "@prisma/client";
import { AppError, COPY, offeringCreateSchema, offeringUpdateSchema, parseBody } from "@enrollment/shared";
import { recordAudit } from "../audit/audit.service";
import { prisma, transaction } from "../platform/db";
import { assertNotLocked } from "../platform/edit-lock";
import { pageOf, parsePage } from "../platform/pagination";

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
const noDiscipline = () => new AppError(400, "VALIDATION_ERROR", "Select a discipline.", [{ field: "disciplineId", message: "Select a discipline." }]);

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
  const o = await prisma.offering.findUnique({ where: { id }, include: { discipline: true } }).catch(() => null);
  if (!o) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  return offeringBody(o);
}

export async function updateOffering(actorId: string, id: string, raw: unknown) {
  const body = parseBody(offeringUpdateSchema, raw);
  try {
    await transaction(async (tx) => {
      await assertNotLocked(tx);
      const current = await tx.offering.findUnique({ where: { id }, include: { discipline: true } });
      if (!current) throw new AppError(404, "NOT_FOUND", COPY.notFound);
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
