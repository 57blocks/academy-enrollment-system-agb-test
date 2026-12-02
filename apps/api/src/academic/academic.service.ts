import type { Prisma } from "@prisma/client";
import { AppError, COPY, parseBody, profileSchema } from "@enrollment/shared";
import { recordAudit } from "../audit/audit.service";
import { prisma, transaction, type Db } from "../platform/db";
import { assertNotLocked } from "../platform/edit-lock";
import { pageOf, parsePage } from "../platform/pagination";

type ProfileRow = Prisma.AcademicProfileGetPayload<{ include: { completedDisciplines: { include: { discipline: true } } } }> | null;

const grade = (g: Prisma.Decimal | null | undefined) => (g === null || g === undefined ? null : Number(g));

export async function studentView(db: Db, studentId: string) {
  const student = await db.user.findFirst({ where: { id: studentId, role: "student" } });
  if (!student) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  const profile: ProfileRow = await db.academicProfile.findUnique({ where: { studentId }, include: { completedDisciplines: { include: { discipline: true } } } });
  return {
    studentId: student.id,
    name: student.name,
    completedCredits: profile?.completedCredits ?? null,
    gradeAverage: grade(profile?.gradeAverage),
    completedDisciplines: (profile?.completedDisciplines ?? [])
      .map((d) => ({ id: d.discipline.id, code: d.discipline.code, name: d.discipline.name }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    reviewStatus: (profile?.reviewStatus ?? "needs_secretary_review") as "complete" | "needs_secretary_review",
    updatedAt: profile?.updatedAt.toISOString() ?? null,
  };
}

export async function listStudents(query: Record<string, unknown>) {
  const p = parsePage(query);
  const where = { role: "student" as const };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where, orderBy: { id: "asc" }, skip: p.skip, take: p.take,
      include: { academicProfile: { include: { completedDisciplines: { include: { discipline: true } } } } },
    }),
    prisma.user.count({ where }),
  ]);
  return pageOf(
    rows.map((u) => ({
      studentId: u.id,
      name: u.name,
      completedCredits: u.academicProfile?.completedCredits ?? null,
      gradeAverage: grade(u.academicProfile?.gradeAverage),
      completedDisciplines: (u.academicProfile?.completedDisciplines ?? [])
        .map((d) => ({ id: d.discipline.id, code: d.discipline.code, name: d.discipline.name }))
        .sort((a, b) => a.code.localeCompare(b.code)),
      reviewStatus: (u.academicProfile?.reviewStatus ?? "needs_secretary_review") as "complete" | "needs_secretary_review",
    })),
    total,
    p,
  );
}

export async function saveProfile(actorId: string, studentId: string, raw: unknown) {
  const body = parseBody(profileSchema, raw);
  await transaction(async (tx) => {
    await assertNotLocked(tx);
    // Serialise saves for one student so the audit "before" values chain correctly.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;
    const student = await tx.user.findFirst({ where: { id: studentId, role: "student" } });
    if (!student) throw new AppError(404, "NOT_FOUND", COPY.notFound);
    const ids = [...new Set(body.completedDisciplineIds)];
    if ((await tx.discipline.count({ where: { id: { in: ids } } })) !== ids.length) {
      throw new AppError(400, "VALIDATION_ERROR", "Select valid disciplines.", [{ field: "completedDisciplineIds", message: "Select valid disciplines." }]);
    }
    const before = await tx.academicProfile.findUnique({ where: { studentId } });
    const beforeDisciplineIds = (await tx.academicProfileDiscipline.findMany({ where: { studentId }, select: { disciplineId: true } }))
      .map((d) => d.disciplineId)
      .sort();
    const reviewStatus = body.completedCredits !== null && body.gradeAverage !== null ? "complete" : "needs_secretary_review";
    await tx.academicProfile.upsert({
      where: { studentId },
      create: { studentId, completedCredits: body.completedCredits, gradeAverage: body.gradeAverage, reviewStatus },
      update: { completedCredits: body.completedCredits, gradeAverage: body.gradeAverage, reviewStatus },
    });
    await tx.academicProfileDiscipline.deleteMany({ where: { studentId } });
    await tx.academicProfileDiscipline.createMany({ data: ids.map((disciplineId) => ({ studentId, disciplineId })) });

    // Completed prerequisites decide eligibility in the decision run, so changing them is result-affecting (F010).
    const afterDisciplineIds = [...ids].sort();
    if (JSON.stringify(beforeDisciplineIds) !== JSON.stringify(afterDisciplineIds)) {
      await recordAudit(tx, {
        actorUserId: actorId, actionType: "prerequisites_changed", objectType: "academic_profile", objectId: studentId,
        before: beforeDisciplineIds, after: afterDisciplineIds,
        summary: `Completed prerequisites of ${student.name} changed: ${beforeDisciplineIds.length} → ${afterDisciplineIds.length}`,
      });
    }

    const beforeCredits = before?.completedCredits ?? null;
    if (beforeCredits !== body.completedCredits) {
      await recordAudit(tx, {
        actorUserId: actorId, actionType: "completed_credits_changed", objectType: "academic_profile", objectId: studentId,
        before: beforeCredits, after: body.completedCredits, summary: `Completed credits of ${student.name} changed ${beforeCredits ?? "—"} → ${body.completedCredits ?? "—"}`,
      });
    }
    const beforeGrade = grade(before?.gradeAverage);
    if (beforeGrade !== body.gradeAverage) {
      await recordAudit(tx, {
        actorUserId: actorId, actionType: "grade_average_changed", objectType: "academic_profile", objectId: studentId,
        before: beforeGrade, after: body.gradeAverage, summary: `Grade average of ${student.name} changed ${beforeGrade ?? "—"} → ${body.gradeAverage ?? "—"}`,
      });
    }
  });
  return studentView(prisma, studentId);
}
