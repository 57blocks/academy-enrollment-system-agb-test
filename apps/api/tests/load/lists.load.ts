/**
 * Volume + perf for every paginated list endpoint: 10 000 rows in the table the endpoint reads (task default — the PRD
 * and .ab/questions.json give no list volume; Q-017 fixes the page size at 50).
 * For each list: walk every page → sum of page sizes = reported total = rows in the database, no item on two pages,
 * order equals the database order of the endpoint's sort keys (ties included), per-row aggregates add up; then
 * p95 ≤ 1 000 ms for the first page and for the last (deepest) page.
 * Every block inserts its own rows in beforeAll and deletes them in afterAll.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, loginAs, prisma, secretary, startApp, stopApps } from "../../test/helpers";
import { P95_MS, PAGE_SIZE, ROWS, expectCleanPaging, inChunks, measureP95, walkPages } from "./load-helpers";

let app: FastifyInstance;
let sec: Client;

beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);

const pad = (i: number, n = 5) => String(i).padStart(n, "0");

async function expectP95(client: Client, url: string, total: number) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sep = url.includes("?") ? "&" : "?";
  const first = await measureP95(() => client.get(`${url}${sep}page=1&pageSize=${PAGE_SIZE}`));
  const deep = await measureP95(() => client.get(`${url}${sep}page=${last}&pageSize=${PAGE_SIZE}`));
  expect(first.p95, `${url} page 1 p95 ${first.p95.toFixed(1)} ms (max ${first.max.toFixed(1)})`).toBeLessThanOrEqual(P95_MS);
  expect(deep.p95, `${url} page ${last} p95 ${deep.p95.toFixed(1)} ms (max ${deep.max.toFixed(1)})`).toBeLessThanOrEqual(P95_MS);
}

// -------------------------------------------------------------------------------------------------
describe("GET /api/disciplines with 10 000 disciplines", () => {
  const ids: string[] = [];
  beforeAll(async () => {
    const rows = Array.from({ length: ROWS }, (_, i) => {
      const id = randomUUID();
      ids.push(id);
      const code = `VD${pad(i)}`;
      return { id, code, codeKey: code.toLowerCase(), name: `Volume discipline ${i}`, creditValue: 1 + (i % 6) };
    });
    await inChunks(rows, 2_000, (c) => prisma.discipline.createMany({ data: c }));
    // every 10th discipline lists the two before it as prerequisites
    const prereqs = rows.flatMap((r, i) => (i % 10 === 9 ? [{ disciplineId: r.id, prerequisiteId: ids[i - 1] }, { disciplineId: r.id, prerequisiteId: ids[i - 2] }] : []));
    await prisma.disciplinePrerequisite.createMany({ data: prereqs });
  });
  afterAll(async () => {
    await prisma.disciplinePrerequisite.deleteMany({ where: { disciplineId: { in: ids } } });
    await prisma.discipline.deleteMany({ where: { id: { in: ids } } });
  });

  it("paging covers every row once, in code order; prerequisite counts add up", async () => {
    const { items, total, pages } = await walkPages<{ id: string; code: string; prerequisiteCount: number; creditValue: number }>(sec, "/api/disciplines");
    expect(total).toBe(await prisma.discipline.count());
    expect(total).toBeGreaterThanOrEqual(ROWS);
    expectCleanPaging(pages, (d) => d.id, total);
    const expected = await prisma.discipline.findMany({ orderBy: [{ codeKey: "asc" }], select: { id: true } });
    expect(items.map((d) => d.id)).toEqual(expected.map((d) => d.id));
    expect(items.reduce((s, d) => s + d.prerequisiteCount, 0)).toBe(await prisma.disciplinePrerequisite.count());
    const credits = await prisma.discipline.aggregate({ _sum: { creditValue: true } });
    expect(items.reduce((s, d) => s + d.creditValue, 0)).toBe(credits._sum.creditValue);
  });

  it("p95 ≤ 1000 ms (first and last page)", async () => {
    await expectP95(sec, "/api/disciplines", await prisma.discipline.count());
  });
});

// -------------------------------------------------------------------------------------------------
describe("GET /api/offerings with 10 000 offerings (100 periods × 100 disciplines)", () => {
  const disciplineIds: string[] = [];
  const PERIODS = 100;
  beforeAll(async () => {
    const ds = Array.from({ length: ROWS / PERIODS }, (_, i) => {
      const id = randomUUID();
      disciplineIds.push(id);
      const code = `VO${pad(i, 3)}`;
      return { id, code, codeKey: code.toLowerCase(), name: `Volume offering discipline ${i}`, creditValue: 3 };
    });
    await prisma.discipline.createMany({ data: ds });
    const rows = [];
    for (let p = 0; p < PERIODS; p++) for (let d = 0; d < ds.length; d++) rows.push({ disciplineId: ds[d].id, academicPeriod: `VOL-OFF-${pad(p, 3)}`, sectionCode: "A", seatCapacity: 1 + ((p * 7 + d) % 40) });
    await inChunks(rows, 2_000, (c) => prisma.offering.createMany({ data: c }));
  });
  afterAll(async () => {
    await prisma.offering.deleteMany({ where: { disciplineId: { in: disciplineIds } } });
    await prisma.discipline.deleteMany({ where: { id: { in: disciplineIds } } });
  });

  it("paging covers every row once, in (period, code, section) order; seat capacities add up", async () => {
    const { items, total, pages } = await walkPages<{ id: string; seatCapacity: number }>(sec, "/api/offerings");
    expect(total).toBe(await prisma.offering.count());
    expect(total).toBeGreaterThanOrEqual(ROWS);
    expectCleanPaging(pages, (o) => o.id, total);
    const expected = await prisma.offering.findMany({ orderBy: [{ academicPeriod: "asc" }, { discipline: { codeKey: "asc" } }, { sectionCode: "asc" }], select: { id: true } });
    expect(items.map((o) => o.id)).toEqual(expected.map((o) => o.id));
    const seats = await prisma.offering.aggregate({ _sum: { seatCapacity: true } });
    expect(items.reduce((s, o) => s + o.seatCapacity, 0)).toBe(seats._sum.seatCapacity);
  });

  it("the academicPeriod filter pages only that period", async () => {
    const period = "VOL-OFF-042";
    const { items, total, pages } = await walkPages<{ id: string; academicPeriod: string }>(sec, `/api/offerings?academicPeriod=${period}`);
    expect(total).toBe(await prisma.offering.count({ where: { academicPeriod: period } }));
    expect(total).toBe(ROWS / PERIODS);
    expectCleanPaging(pages, (o) => o.id, total);
    expect(items.every((o) => o.academicPeriod === period)).toBe(true);
  });

  it("p95 ≤ 1000 ms (first and last page)", async () => {
    await expectP95(sec, "/api/offerings", await prisma.offering.count());
  });
});

// -------------------------------------------------------------------------------------------------
describe("GET /api/students with 10 000 students", () => {
  const ids = Array.from({ length: ROWS }, (_, i) => `VS${pad(i)}`);
  beforeAll(async () => {
    await inChunks(
      ids.map((id) => ({ id, role: "student" as const, name: `Volume student ${id}`, email: `${id.toLowerCase()}@load.example`, passwordHash: "not-a-real-hash" })),
      2_000,
      (c) => prisma.user.createMany({ data: c }),
    );
    // 80 % complete, 10 % incomplete, 10 % without a profile
    const profiles = ids.flatMap((studentId, i) =>
      i % 10 === 0 ? [] : i % 10 === 1 ? [{ studentId, completedCredits: null, gradeAverage: 7.5, reviewStatus: "needs_secretary_review" as const }]
        : [{ studentId, completedCredits: i % 240, gradeAverage: (i % 1001) / 100, reviewStatus: "complete" as const }],
    );
    await inChunks(profiles, 2_000, (c) => prisma.academicProfile.createMany({ data: c }));
  });
  afterAll(async () => {
    await prisma.academicProfile.deleteMany({ where: { studentId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  });

  it("paging covers every student once, in id order; credits and review counts add up", async () => {
    const { items, total, pages } = await walkPages<{ studentId: string; completedCredits: number | null; gradeAverage: number | null; reviewStatus: string }>(sec, "/api/students");
    expect(total).toBe(await prisma.user.count({ where: { role: "student" } }));
    expect(total).toBeGreaterThanOrEqual(ROWS);
    expectCleanPaging(pages, (s) => s.studentId, total);
    const expected = await prisma.user.findMany({ where: { role: "student" }, orderBy: { id: "asc" }, select: { id: true } });
    expect(items.map((s) => s.studentId)).toEqual(expected.map((s) => s.id));
    const agg = await prisma.academicProfile.aggregate({ where: { student: { role: "student" } }, _sum: { completedCredits: true, gradeAverage: true } });
    expect(items.reduce((s, x) => s + (x.completedCredits ?? 0), 0)).toBe(agg._sum.completedCredits);
    // grade average: 2 decimals (Q-011) — compare in hundredths
    expect(items.reduce((s, x) => s + Math.round((x.gradeAverage ?? 0) * 100), 0)).toBe(Math.round(Number(agg._sum.gradeAverage) * 100));
    const complete = await prisma.academicProfile.count({ where: { reviewStatus: "complete", student: { role: "student" } } });
    expect(items.filter((s) => s.reviewStatus === "complete").length).toBe(complete);
    expect(items.filter((s) => s.reviewStatus === "needs_secretary_review").length).toBe(total - complete);
  });

  it("p95 ≤ 1000 ms (first and last page)", async () => {
    await expectP95(sec, "/api/students", await prisma.user.count({ where: { role: "student" } }));
  });
});

// -------------------------------------------------------------------------------------------------
describe("GET /api/cycles with 10 000 cycles", () => {
  const PREFIX = "VOL-CYC-";
  beforeAll(async () => {
    const statuses = ["draft_setup", "closed", "results_published"] as const;
    const day = 86_400_000;
    const rows = Array.from({ length: ROWS }, (_, i) => ({
      academicPeriod: `${PREFIX}${pad(Math.floor(i / 3), 4)}`,
      cycleNumber: (i % 3) + 1,
      status: statuses[i % 3],
      applicationStartAt: new Date(Date.now() - 400 * day + i * 60_000),
      applicationEndAt: new Date(Date.now() - 300 * day + i * 60_000),
    }));
    await inChunks(rows, 2_000, (c) => prisma.enrollmentCycle.createMany({ data: c }));
  });
  afterAll(async () => {
    await prisma.enrollmentCycle.deleteMany({ where: { academicPeriod: { startsWith: PREFIX } } });
  });

  it("paging covers every cycle once, in (period, number) order; status counts add up", async () => {
    const { items, total, pages } = await walkPages<{ id: string; status: string }>(sec, "/api/cycles");
    expect(total).toBe(await prisma.enrollmentCycle.count());
    expect(total).toBeGreaterThanOrEqual(ROWS);
    expectCleanPaging(pages, (c) => c.id, total);
    const expected = await prisma.enrollmentCycle.findMany({ orderBy: [{ academicPeriod: "asc" }, { cycleNumber: "asc" }], select: { id: true } });
    expect(items.map((c) => c.id)).toEqual(expected.map((c) => c.id));
    const grouped = await prisma.enrollmentCycle.groupBy({ by: ["status"], _count: { _all: true } });
    for (const g of grouped) expect(items.filter((c) => c.status === g.status).length, g.status).toBe(g._count._all);
  });

  it("p95 ≤ 1000 ms (first and last page)", async () => {
    await expectP95(sec, "/api/cycles", await prisma.enrollmentCycle.count());
  });
});

// -------------------------------------------------------------------------------------------------
describe("GET /api/audit-log with 10 000 entries (timestamps tied in groups of 7)", () => {
  const OBJECT_TYPE = "load-volume";
  beforeAll(async () => {
    const base = Date.now() - 100 * 86_400_000;
    const rows = Array.from({ length: ROWS }, (_, i) => ({
      actorUserId: "SEC001",
      actionType: "seat_capacity_changed" as const,
      objectType: OBJECT_TYPE,
      objectId: `obj-${i}`,
      beforeValue: i,
      afterValue: i + 1,
      summary: `Load entry ${i}`,
      timestamp: new Date(base + Math.floor(i / 7) * 1_000), // same timestamp for 7 entries → order must fall back to id
    }));
    await inChunks(rows, 2_000, (c) => prisma.auditLogEntry.createMany({ data: c }));
  });
  afterAll(async () => {
    await prisma.auditLogEntry.deleteMany({ where: { objectType: OBJECT_TYPE } });
  });

  it("paging covers every entry once, newest first with a stable tie order; two walks give the same order", async () => {
    const first = await walkPages<{ id: string; timestamp: string }>(sec, "/api/audit-log");
    expect(first.total).toBe(await prisma.auditLogEntry.count());
    expect(first.total).toBeGreaterThanOrEqual(ROWS);
    expectCleanPaging(first.pages, (e) => e.id, first.total);
    const expected = await prisma.auditLogEntry.findMany({ orderBy: [{ timestamp: "desc" }, { id: "desc" }], select: { id: true } });
    expect(first.items.map((e) => e.id)).toEqual(expected.map((e) => e.id));
    const again = await walkPages<{ id: string }>(sec, "/api/audit-log");
    expect(again.items.map((e) => e.id)).toEqual(first.items.map((e) => e.id));
    const mine = first.items.filter((e: any) => e.objectType === OBJECT_TYPE);
    expect(mine.length).toBe(ROWS);
  });

  it("p95 ≤ 1000 ms (first and last page)", async () => {
    await expectP95(sec, "/api/audit-log", await prisma.auditLogEntry.count());
  });
});

// -------------------------------------------------------------------------------------------------
describe("GET /api/student/applications — one student with 10 000 applications (timestamps tied in groups of 5)", () => {
  const STUDENT = "VAPPSTUDENT";
  const PERIOD = "VOL-APPS";
  let student: Client;
  let disciplineIds: string[] = [];
  beforeAll(async () => {
    const ana = await prisma.user.findUniqueOrThrow({ where: { email: "ana@example.edu" } });
    await prisma.user.create({
      data: { id: STUDENT, role: "student", name: "Volume Applicant", email: "vappstudent@load.example", passwordHash: ana.passwordHash }, // same password as the seeded accounts
    });
    const ds = Array.from({ length: 100 }, (_, i) => ({ id: randomUUID(), code: `VA${pad(i, 3)}`, codeKey: `va${pad(i, 3)}`, name: `Volume app discipline ${i}`, creditValue: 3 }));
    disciplineIds = ds.map((d) => d.id);
    await prisma.discipline.createMany({ data: ds });
    await prisma.offering.createMany({ data: ds.map((d) => ({ disciplineId: d.id, academicPeriod: PERIOD, sectionCode: "A", seatCapacity: 5 })) });
    const offerings = await prisma.offering.findMany({ where: { academicPeriod: PERIOD } });
    const day = 86_400_000;
    // History in the 3 published cycles of the period; canceled/rejected only, so the active-application index never clashes.
    const cycles = [];
    for (let n = 1; n <= 3; n++) {
      cycles.push(await prisma.enrollmentCycle.create({ data: { academicPeriod: PERIOD, cycleNumber: n, status: "results_published", applicationStartAt: new Date(Date.now() - 300 * day), applicationEndAt: new Date(Date.now() - 200 * day) } }));
    }
    const base = Date.now() - 250 * day;
    const rows = Array.from({ length: ROWS }, (_, i) => ({
      studentId: STUDENT,
      offeringId: offerings[i % offerings.length].id,
      cycleId: cycles[i % 3].id,
      status: i % 4 === 0 ? ("canceled" as const) : ("rejected" as const),
      reason: i % 4 === 0 ? null : ("no_seats_rank_too_low" as const),
      canceledAt: i % 4 === 0 ? new Date(base + i * 1_000) : null,
      submittedAt: new Date(base + Math.floor(i / 5) * 1_000),
    }));
    await inChunks(rows, 2_000, (c) => prisma.application.createMany({ data: c }));
    student = await loginAs(app, "vappstudent@load.example");
  });
  afterAll(async () => {
    await prisma.application.deleteMany({ where: { studentId: STUDENT } });
    await prisma.session.deleteMany({ where: { userId: STUDENT } });
    await prisma.enrollmentCycle.deleteMany({ where: { academicPeriod: PERIOD } });
    await prisma.offering.deleteMany({ where: { academicPeriod: PERIOD } });
    await prisma.discipline.deleteMany({ where: { id: { in: disciplineIds } } });
    await prisma.user.deleteMany({ where: { id: STUDENT } });
  });

  it("paging covers every own application once, newest first with a stable tie order; status counts add up", async () => {
    const { items, total, pages } = await walkPages<{ id: string; status: string }>(student, "/api/student/applications");
    expect(total).toBe(await prisma.application.count({ where: { studentId: STUDENT } }));
    expect(total).toBe(ROWS);
    expectCleanPaging(pages, (a) => a.id, total);
    const expected = await prisma.application.findMany({ where: { studentId: STUDENT }, orderBy: [{ submittedAt: "desc" }, { id: "desc" }], select: { id: true } });
    expect(items.map((a) => a.id)).toEqual(expected.map((a) => a.id));
    expect(items.filter((a) => a.status === "canceled").length).toBe(await prisma.application.count({ where: { studentId: STUDENT, status: "canceled" } }));
    expect(items.filter((a) => a.status === "rejected").length).toBe(await prisma.application.count({ where: { studentId: STUDENT, status: "rejected" } }));
  });

  it("p95 ≤ 1000 ms (first and last page)", async () => {
    await expectP95(student, "/api/student/applications", ROWS);
  });
});
