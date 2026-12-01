/** pnpm db:fresh — create the database if needed, migrate, wipe, seed fixed data. Safe to run repeatedly. */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";
import { assertDisposable, databaseName, databaseUrl, seedPassword } from "./db-url";
import { FIXED_DISCIPLINES, INACTIVE_STUDENT, NAMED_STUDENTS, SECRETARY, extraDiscipline, studentId } from "./seed-data";

const apiDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const url = databaseUrl();
const name = databaseName(url);
assertDisposable(name);

async function ensureDatabase() {
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new PrismaClient({ datasources: { db: { url: admin.toString() } } });
  try {
    const rows = await client.$queryRaw<{ n: number }[]>`SELECT 1 AS n FROM pg_database WHERE datname = ${name}`;
    if (!rows.length) await client.$executeRawUnsafe(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
  } finally {
    await client.$disconnect();
  }
}

function migrate() {
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"], { cwd: apiDir, env: process.env, stdio: ["ignore", "ignore", "inherit"] });
}

const day = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * day);

async function seed(prisma: PrismaClient) {
  const tables = ["audit_log_entries", "edit_locks", "enrollment_results", "decision_runs", "applications", "enrollment_cycles", "offerings",
    "academic_profile_disciplines", "academic_profiles", "discipline_prerequisites", "disciplines", "sessions", "users"];
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);

  const password = seedPassword();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  // ---- users -------------------------------------------------------------------------------------------------------
  const students = [...NAMED_STUDENTS];
  for (let n = 4; n <= 55; n++) students.push({ id: studentId(n), name: `Student ${studentId(n)}`, email: `${studentId(n).toLowerCase()}@example.edu` });
  await prisma.user.createMany({
    data: [
      { ...SECRETARY, role: "secretary", passwordHash },
      ...students.map((s) => ({ ...s, role: "student" as const, passwordHash })),
      { ...INACTIVE_STUDENT, role: "student" as const, passwordHash, accountStatus: "inactive" as const },
    ],
  });

  // ---- disciplines (55) --------------------------------------------------------------------------------------------
  const disciplineDefs = [...FIXED_DISCIPLINES, ...Array.from({ length: 52 }, (_, i) => extraDiscipline(i + 1))];
  const disc: Record<string, { id: string }> = {};
  for (const d of disciplineDefs) {
    disc[d.code] = await prisma.discipline.create({ data: { code: d.code, codeKey: d.code.toLowerCase(), name: d.name, creditValue: d.creditValue } });
  }
  for (const d of disciplineDefs) {
    for (const p of d.prerequisites) await prisma.disciplinePrerequisite.create({ data: { disciplineId: disc[d.code].id, prerequisiteId: disc[p].id } });
  }

  // ---- academic profiles -------------------------------------------------------------------------------------------
  const profile = async (id: string, credits: number | null, grade: number | null, done: string[]) => {
    await prisma.academicProfile.create({
      data: {
        studentId: id, completedCredits: credits, gradeAverage: grade,
        reviewStatus: credits !== null && grade !== null ? "complete" : "needs_secretary_review",
        completedDisciplines: { create: done.map((c) => ({ disciplineId: disc[c].id })) },
      },
    });
  };
  await profile("S001", 110, 8.4, ["MATH101", "CS201"]);
  await profile("S002", 90, 8.0, ["MATH101", "CS201"]);
  await profile("S003", null, 7.8, ["MATH101"]); // needs Secretary review
  for (let n = 4; n <= 54; n++) {
    if (n === 50) await profile(studentId(n), null, 6.5, []); // needs review, no application
    else await profile(studentId(n), 20 + n, 6 + (n % 4), n % 2 ? ["MATH101"] : []);
  }
  // S055 has no profile at all: the applicant with no academic profile in the Winter cycle (tests only)

  // ---- periods, offerings, cycles ---------------------------------------------------------------------------------
  const offering = (period: string, code: string, section: string, seatCapacity: number) =>
    prisma.offering.create({ data: { disciplineId: disc[code].id, academicPeriod: period, sectionCode: section, seatCapacity } });
  const cycle = (period: string, number: number, status: "draft_setup" | "open_for_applications" | "closed" | "results_published", startDays: number, endDays: number) =>
    prisma.enrollmentCycle.create({
      data: { academicPeriod: period, cycleNumber: number, status, applicationStartAt: new Date(Date.now() + startDays * day), applicationEndAt: new Date(Date.now() + endDays * day) },
    });
  const apply = (studentId: string, offeringId: string, cycleId: string, status: "submitted" | "canceled" | "enrolled" | "rejected", submittedAt: Date, reason?: "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low") =>
    prisma.application.create({ data: { studentId, offeringId, cycleId, status, submittedAt, reason: reason ?? null, canceledAt: status === "canceled" ? new Date(submittedAt.getTime() + 3_600_000) : null } });

  // 2026 Spring: cycle 1 published, cycle 2 open
  const spring = "2026 Spring";
  const sMath = await offering(spring, "MATH101", "A", 5);
  const sCs201 = await offering(spring, "CS201", "A", 2);
  const sCs301 = await offering(spring, "CS301", "A", 1);
  const spring1 = await cycle(spring, 1, "results_published", -90, -60);
  const spring2 = await cycle(spring, 2, "open_for_applications", -5, 30);
  const a1 = await apply("S001", sCs301.id, spring1.id, "enrolled", ago(70), "enrolled");
  const a2 = await apply("S002", sCs301.id, spring1.id, "rejected", ago(70.5), "no_seats_rank_too_low");
  const a3 = await apply("S003", sCs301.id, spring1.id, "rejected", ago(71), "prerequisite_not_completed");
  const a4 = await apply("S001", sCs201.id, spring1.id, "enrolled", ago(70), "enrolled"); // CS201-A: capacity 2, one seat taken by Ana
  const run1 = await prisma.decisionRun.create({ data: { cycleId: spring1.id, status: "published", triggeredById: SECRETARY.id, isRerun: false, startedAt: ago(65), completedAt: ago(65) } });
  const result = (app: { id: string }, sid: string, off: { id: string }, decision: "enrolled" | "rejected", reason: "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low", rank: number | null, credits: number, grade: number) =>
    prisma.enrollmentResult.create({
      data: { decisionRunId: run1.id, applicationId: app.id, studentId: sid, offeringId: off.id, decision, reason, rankPosition: rank, priorityCompletedCredits: credits, priorityGradeAverage: grade, publishedAt: ago(64) },
    });
  await result(a1, "S001", sCs301, "enrolled", "enrolled", 1, 110, 8.4);
  await result(a2, "S002", sCs301, "rejected", "no_seats_rank_too_low", 2, 90, 8.0);
  await result(a3, "S003", sCs301, "rejected", "prerequisite_not_completed", null, 0, 7.8);
  await result(a4, "S001", sCs201, "enrolled", "enrolled", 1, 110, 8.4);
  // Bruno in the open cycle: one canceled and one submitted application (a re-apply)
  await apply("S002", sMath.id, spring2.id, "canceled", ago(3));
  await apply("S002", sMath.id, spring2.id, "submitted", ago(2));

  // 2026 Summer: cycle 1 closed; S001, S002 complete, S003 needs review
  const summerOffering = await offering("2026 Summer", "MATH101", "A", 3);
  const summer = await cycle("2026 Summer", 1, "closed", -40, -10);
  for (const [i, sid] of ["S001", "S002", "S003"].entries()) await apply(sid, summerOffering.id, summer.id, "submitted", ago(20 - i));

  // 2026 Autumn: cycle 1 closed, only complete applicants, two applicants for a 1-seat offering
  const autumnOffering = await offering("2026 Autumn", "MATH101", "A", 1);
  const autumn = await cycle("2026 Autumn", 1, "closed", -30, -5);
  await apply("S001", autumnOffering.id, autumn.id, "submitted", ago(15));
  await apply("S002", autumnOffering.id, autumn.id, "submitted", ago(14));

  // 2026 Fall: cycle 1 draft with one offering; 2027 Spring: draft without offerings
  await offering("2026 Fall", "CS201", "A", 10);
  await cycle("2026 Fall", 1, "draft_setup", 10, 40);
  await cycle("2027 Spring", 1, "draft_setup", 60, 90);

  // 2026 Winter (tests only): a closed cycle whose applicant S055 has no academic profile
  const winterOffering = await offering("2026 Winter", "MATH101", "A", 5);
  const winter = await cycle("2026 Winter", 1, "closed", -20, -2);
  await apply("S055", winterOffering.id, winter.id, "submitted", ago(8));

  // ---- audit log (> 50 entries, newest first by timestamp) ---------------------------------------------------------
  const kinds = [
    ["seat_capacity_changed", "offering", "Seat capacity changed"],
    ["prerequisites_changed", "discipline", "Prerequisites changed"],
    ["completed_credits_changed", "academic_profile", "Completed credits changed"],
    ["grade_average_changed", "academic_profile", "Grade average changed"],
  ] as const;
  await prisma.auditLogEntry.createMany({
    data: Array.from({ length: 60 }, (_, i) => {
      const [actionType, objectType, label] = kinds[i % kinds.length];
      return {
        actorUserId: SECRETARY.id, actionType, objectType, objectId: i % 2 ? studentId(1 + (i % 50)) : sCs201.id,
        beforeValue: i, afterValue: i + 1, summary: `${label} from ${i} to ${i + 1} (history)`, timestamp: new Date(Date.now() - (100 + i) * 3_600_000),
      };
    }),
  });
  await prisma.auditLogEntry.createMany({
    data: [
      { actorUserId: SECRETARY.id, actionType: "decision_run", objectType: "decision_run", objectId: run1.id, summary: "Decision run for 2026 Spring cycle 1", timestamp: ago(65) },
      { actorUserId: SECRETARY.id, actionType: "results_published", objectType: "cycle", objectId: spring1.id, summary: "Results published for 2026 Spring cycle 1", timestamp: ago(64) },
    ],
  });
  void a1; void winter;
  return password;
}

await ensureDatabase();
migrate();
const prisma = new PrismaClient();
try {
  const password = await seed(prisma);
  console.log("Database ready. Sign-in accounts:");
  console.log(`secretary  ${SECRETARY.email}  ${password}`);
  console.log(`student  ${NAMED_STUDENTS[0].email}  ${password}`);
} finally {
  await prisma.$disconnect();
}
