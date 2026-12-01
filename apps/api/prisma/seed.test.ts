import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../test/helpers";

const root = fileURLToPath(new URL("../../../", import.meta.url));
afterAll(async () => {
  await prisma.$disconnect();
});

const dbFresh = () => execFileSync("pnpm", ["db:fresh"], { cwd: root, env: process.env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

describe("db:fresh", () => {
  it("AT-091 pnpm db:fresh run twice exits 0 both times and prints one sign-in line per role; the seed contains the cycle, application, run and profile statuses of the state machines", { timeout: 300_000 }, async () => {
    const outputs = [dbFresh(), dbFresh()]; // execFileSync throws on a non-zero exit
    for (const out of outputs) {
      const lines = out.split("\n").map((l) => l.trim());
      const secretaryLines = lines.filter((l) => /^secretary\s+secretary@example\.edu\s+\S+/.test(l));
      const studentLines = lines.filter((l) => /^student\s+ana@example\.edu\s+\S+/.test(l));
      expect(secretaryLines).toHaveLength(1);
      expect(studentLines).toHaveLength(1);
      expect(secretaryLines[0]).toContain(process.env.DEV_SEED_PASSWORD!);
    }

    // idempotent: the second run did not duplicate fixed records
    expect(await prisma.user.count({ where: { id: { in: ["SEC001", "S001", "S002", "S003"] } } })).toBe(4);
    expect(await prisma.discipline.count({ where: { codeKey: { in: ["math101", "cs201", "cs301"] } } })).toBe(3);

    const distinct = async <T>(rows: Promise<{ v: T }[]>) => (await rows).map((r) => r.v).sort();
    const cycles = await distinct(prisma.$queryRaw`SELECT DISTINCT status::text AS v FROM enrollment_cycles`);
    // decision_processing / processing are transient states that would hold the global edit lock: not seeded.
    expect(cycles).toEqual(expect.arrayContaining(["closed", "draft_setup", "open_for_applications", "results_published"]));
    const applications = await distinct(prisma.$queryRaw`SELECT DISTINCT status::text AS v FROM applications`);
    expect(applications).toEqual(expect.arrayContaining(["canceled", "enrolled", "rejected", "submitted"]));
    const profiles = await distinct(prisma.$queryRaw`SELECT DISTINCT review_status::text AS v FROM academic_profiles`);
    expect(profiles).toEqual(["complete", "needs_secretary_review"]);
    const runs = await distinct(prisma.$queryRaw`SELECT DISTINCT status::text AS v FROM decision_runs`);
    expect(runs).toContain("published");
    expect(await prisma.editLock.count()).toBe(0);
    expect(await prisma.decisionRun.count({ where: { status: "processing" } })).toBe(0);

    // the PRD sample data
    const spring1 = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { academicPeriod_cycleNumber: { academicPeriod: "2026 Spring", cycleNumber: 1 } } });
    expect(spring1.status).toBe("results_published");
    const spring2 = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { academicPeriod_cycleNumber: { academicPeriod: "2026 Spring", cycleNumber: 2 } } });
    expect(spring2.status).toBe("open_for_applications");
    expect(await prisma.enrollmentCycle.count({ where: { status: "open_for_applications" } })).toBe(1); // exactly one Open cycle
    const summer = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { academicPeriod_cycleNumber: { academicPeriod: "2026 Summer", cycleNumber: 1 } } });
    expect(summer.status).toBe("closed");
    const students = await prisma.user.count({ where: { role: "student", id: { startsWith: "S0" } } });
    expect(students).toBeGreaterThanOrEqual(55);
    expect(await prisma.discipline.count()).toBeGreaterThanOrEqual(55);
    expect(await prisma.user.count({ where: { accountStatus: "inactive" } })).toBeGreaterThanOrEqual(1);
    expect(await prisma.auditLogEntry.count()).toBeGreaterThan(50);
  });
});
