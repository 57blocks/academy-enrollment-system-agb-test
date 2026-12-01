import { Prisma } from "@prisma/client";
import { AppError, COPY, catalogValidation, disciplineCreateSchema, disciplineUpdateSchema, parseBody } from "@enrollment/shared";
import { recordAudit } from "../audit/audit.service";
import { prisma, transaction, type Db } from "../platform/db";
import { assertNotLocked } from "../platform/edit-lock";
import { pageOf, parsePage } from "../platform/pagination";

const { MSG } = catalogValidation;
const withPrereqs = { prerequisites: { include: { prerequisite: true } } } satisfies Prisma.DisciplineInclude;
type DisciplineFull = Prisma.DisciplineGetPayload<{ include: typeof withPrereqs }>;

export const disciplineBody = (d: DisciplineFull) => ({
  id: d.id,
  code: d.code,
  name: d.name,
  creditValue: d.creditValue,
  prerequisites: d.prerequisites
    .map((p) => ({ id: p.prerequisite.id, code: p.prerequisite.code, name: p.prerequisite.name }))
    .sort((a, b) => a.code.localeCompare(b.code)),
});

async function checkPrerequisites(db: Db, ids: string[], selfId?: string): Promise<void> {
  if (selfId && ids.includes(selfId)) {
    throw new AppError(400, "SELF_PREREQUISITE", COPY.selfPrerequisite, [{ field: "prerequisiteIds", message: COPY.selfPrerequisite }]);
  }
  const unique = [...new Set(ids)];
  const found = await db.discipline.count({ where: { id: { in: unique } } });
  if (found !== unique.length) {
    throw new AppError(400, "VALIDATION_ERROR", MSG.prerequisites, [{ field: "prerequisiteIds", message: MSG.prerequisites }]);
  }
}

const taken = () => new AppError(409, "DISCIPLINE_CODE_TAKEN", COPY.disciplineCodeTaken, [{ field: "code", message: COPY.disciplineCodeTaken }]);

export async function createDiscipline(actorId: string, raw: unknown) {
  const body = parseBody(disciplineCreateSchema, raw);
  try {
    const id = await transaction(async (tx) => {
      await assertNotLocked(tx);
      if (await tx.discipline.findUnique({ where: { codeKey: body.code.toLowerCase() } })) throw taken();
      await checkPrerequisites(tx, body.prerequisiteIds);
      const prerequisiteIds = [...new Set(body.prerequisiteIds)].sort();
      const created = await tx.discipline.create({
        data: {
          code: body.code,
          codeKey: body.code.toLowerCase(),
          name: body.name,
          creditValue: body.creditValue,
          prerequisites: { create: prerequisiteIds.map((prerequisiteId) => ({ prerequisiteId })) },
        },
      });
      if (prerequisiteIds.length) {
        await recordAudit(tx, {
          actorUserId: actorId, actionType: "prerequisites_changed", objectType: "discipline", objectId: created.id,
          before: [], after: prerequisiteIds, summary: `Prerequisites of ${created.code} set`,
        });
      }
      return created.id;
    });
    return getDiscipline(id);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw taken();
    throw e;
  }
}

export async function getDiscipline(id: string) {
  const d = await prisma.discipline.findUnique({ where: { id }, include: withPrereqs });
  if (!d) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  return disciplineBody(d);
}

export async function updateDiscipline(actorId: string, id: string, raw: unknown) {
  const body = parseBody(disciplineUpdateSchema, raw);
  try {
    await transaction(async (tx) => {
      await assertNotLocked(tx);
      // Serialise concurrent edits of one discipline so `before` is always the committed state.
      await tx.$queryRaw`SELECT id FROM disciplines WHERE id = ${id} FOR UPDATE`;
      const current = await tx.discipline.findUnique({ where: { id }, include: withPrereqs });
      if (!current) throw new AppError(404, "NOT_FOUND", COPY.notFound);
      if (body.code && body.code.toLowerCase() !== current.codeKey) {
        const clash = await tx.discipline.findUnique({ where: { codeKey: body.code.toLowerCase() } });
        if (clash && clash.id !== id) throw taken();
      }
      if (body.prerequisiteIds) await checkPrerequisites(tx, body.prerequisiteIds, id);
      await tx.discipline.update({
        where: { id },
        data: {
          ...(body.code ? { code: body.code, codeKey: body.code.toLowerCase() } : {}),
          ...(body.name ? { name: body.name } : {}),
          ...(body.creditValue ? { creditValue: body.creditValue } : {}),
        },
      });
      if (body.prerequisiteIds) {
        const before = current.prerequisites.map((p) => p.prerequisiteId).sort();
        const after = [...new Set(body.prerequisiteIds)].sort();
        if (JSON.stringify(before) !== JSON.stringify(after)) {
          await tx.disciplinePrerequisite.deleteMany({ where: { disciplineId: id } });
          await tx.disciplinePrerequisite.createMany({ data: after.map((prerequisiteId) => ({ disciplineId: id, prerequisiteId })) });
          await recordAudit(tx, {
            actorUserId: actorId, actionType: "prerequisites_changed", objectType: "discipline", objectId: id,
            before, after, summary: `Prerequisites of ${body.code ?? current.code} changed: ${before.length} → ${after.length}`,
          });
        }
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw taken();
    throw e;
  }
  return getDiscipline(id);
}

export async function listDisciplines(query: Record<string, unknown>) {
  const p = parsePage(query);
  const [rows, total] = await Promise.all([
    prisma.discipline.findMany({ orderBy: [{ codeKey: "asc" }], skip: p.skip, take: p.take, include: { _count: { select: { prerequisites: true } } } }),
    prisma.discipline.count(),
  ]);
  return pageOf(
    rows.map((d) => ({ id: d.id, code: d.code, name: d.name, creditValue: d.creditValue, prerequisiteCount: d._count.prerequisites })),
    total,
    p,
  );
}
