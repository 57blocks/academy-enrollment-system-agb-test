/**
 * Summary endpoints at the Q-005 pilot scale (~1 000 students, ~100 offerings, ~5 000 applications in one cycle):
 *  - GET  /api/cycles/:id/decision-readiness   (perf)
 *  - POST /api/cycles/:id/decision-runs        (PRD NFR: the decision run completes in under 5 minutes)
 *  - GET  /api/cycles/:id/results              (counts add up against the database; remaining seats; ranking order; perf)
 *  - GET  /api/student/offerings               (after publication, cycle 2 open: exactly the offerings with seats left; perf)
 * The data lives in its own academic period; the opened cycle 2 is closed again in afterAll.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, bruno, prisma, secretary, startApp, stopApps, uid, waitForNoProcessingRun, waitForRun } from "../../test/helpers";
import { DECISION_RUN_MS, P95_MS, PILOT, inChunks, measureP95 } from "./load-helpers";

let app: FastifyInstance;
let sec: Client;
let student: Client;
const PERIOD = `PILOT-${uid()}`;
let cycleId = "";
let cycle2Id = "";
let runId = "";
const offeringIds: string[] = [];
const disciplineIds: string[] = [];

// deterministic pseudo-random numbers so a failure can be reproduced
let seed = 42;
const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);

beforeAll(async () => {
  await waitForNoProcessingRun();
  app = await startApp();
  sec = await secretary(app);
  student = await bruno(app);

  // 100 disciplines; every 4th requires the previous one
  const ds = Array.from({ length: PILOT.offerings }, (_, i) => {
    const id = randomUUID();
    disciplineIds.push(id);
    const code = `PL${uid()}${i}`.toUpperCase();
    return { id, code, codeKey: code.toLowerCase(), name: `Pilot discipline ${i}`, creditValue: 4 };
  });
  await prisma.discipline.createMany({ data: ds });
  await prisma.disciplinePrerequisite.createMany({ data: ds.flatMap((d, i) => (i % 4 === 3 ? [{ disciplineId: d.id, prerequisiteId: ds[i - 1].id }] : [])) });
  const offerings = ds.map((d) => ({ id: randomUUID(), disciplineId: d.id, academicPeriod: PERIOD, sectionCode: "A", seatCapacity: 10 + Math.floor(rand() * 50) }));
  offeringIds.push(...offerings.map((o) => o.id));
  await prisma.offering.createMany({ data: offerings });

  const cycle = await prisma.enrollmentCycle.create({
    data: { academicPeriod: PERIOD, cycleNumber: 1, status: "closed", applicationStartAt: new Date(Date.now() - 20 * 86_400_000), applicationEndAt: new Date(Date.now() - 86_400_000) },
  });
  cycleId = cycle.id;

  // 1 000 students with complete profiles; ties on purpose (credits 0..59, grade in 0.5 steps)
  const students = Array.from({ length: PILOT.students }, (_, i) => `PS${uid()}${i}`.toUpperCase());
  await inChunks(students.map((id) => ({ id, role: "student" as const, name: `Pilot ${id}`, email: `${id.toLowerCase()}@pilot.example`, passwordHash: "not-a-real-hash" })), 1_000, (c) => prisma.user.createMany({ data: c }));
  await prisma.academicProfile.createMany({
    data: students.map((studentId) => ({ studentId, completedCredits: Math.floor(rand() * 60), gradeAverage: Math.floor(rand() * 21) / 2, reviewStatus: "complete" as const })),
  });
  await inChunks(
    students.flatMap((studentId) => ds.filter(() => rand() < 0.5).map((d) => ({ studentId, disciplineId: d.id }))),
    5_000,
    (c) => prisma.academicProfileDiscipline.createMany({ data: c }),
  );

  // 5 000 submitted applications: each student applies to 5 distinct offerings; timestamps tied in groups of 3
  const base = Date.now() - 10 * 86_400_000;
  const apps = [];
  for (let s = 0; s < students.length; s++) {
    const picked = new Set<number>();
    while (picked.size < PILOT.applications / PILOT.students) picked.add(Math.floor(rand() * offerings.length));
    for (const o of picked) apps.push({ studentId: students[s], offeringId: offerings[o].id, cycleId, status: "submitted" as const, submittedAt: new Date(base + Math.floor(apps.length / 3) * 1_000) });
  }
  await inChunks(apps, 2_000, (c) => prisma.application.createMany({ data: c }));
});

afterAll(async () => {
  await waitForNoProcessingRun();
  if (cycle2Id) await prisma.enrollmentCycle.updateMany({ where: { id: cycle2Id, status: "open_for_applications" }, data: { status: "closed" } });
  await stopApps();
});

describe(`pilot cycle: ${PILOT.applications} applications, ${PILOT.offerings} offerings, ${PILOT.students} students`, () => {
  it("GET decision-readiness: canRun, no unresolved applicants; p95 ≤ 1000 ms", async () => {
    const r = await sec.get(`/api/cycles/${cycleId}/decision-readiness`);
    expect(r.status).toBe(200);
    expect(r.body.canRun).toBe(true);
    expect(r.body.unresolvedApplicants).toEqual([]);
    const m = await measureP95(() => sec.get(`/api/cycles/${cycleId}/decision-readiness`));
    expect(m.p95, `p95 ${m.p95.toFixed(1)} ms (max ${m.max.toFixed(1)})`).toBeLessThanOrEqual(P95_MS);
  });

  it("POST decision-runs: the run completes in under 5 minutes (PRD NFR)", async () => {
    const t = performance.now();
    const start = await sec.post(`/api/cycles/${cycleId}/decision-runs`);
    expect(start.status, start.raw).toBe(202);
    runId = start.body.id;
    const done = await waitForRun(sec, runId, DECISION_RUN_MS + 30_000);
    const elapsed = performance.now() - t;
    expect(done.status, done.failureMessage ?? "").toBe("completed_unpublished");
    expect(elapsed, `decision run took ${(elapsed / 1000).toFixed(1)} s`).toBeLessThan(DECISION_RUN_MS);
  });

  it("GET results: every application has exactly one result; enrolled/rejected/remaining seats add up against the database; ranking order", async () => {
    expect(runId).not.toBe("");
    const r = await sec.get(`/api/cycles/${cycleId}/results`);
    expect(r.status).toBe(200);
    const body = r.body;
    expect(body.resultsRunStatus).toBe("completed_unpublished");
    expect(body.offerings.length).toBe(PILOT.offerings);

    const submitted = await prisma.application.count({ where: { cycleId, status: "submitted" } });
    expect(submitted).toBe(PILOT.applications);
    const listed = body.offerings.reduce((s: number, o: any) => s + o.enrolled.length + o.rejected.length, 0);
    expect(listed, "results listed = applications").toBe(submitted);
    expect(await prisma.enrollmentResult.count({ where: { decisionRunId: runId } })).toBe(submitted);

    const listedIds = body.offerings.flatMap((o: any) => [...o.enrolled, ...o.rejected].map((x: any) => x.applicationId));
    expect(new Set(listedIds).size, "an application listed twice").toBe(listedIds.length);

    const byOffering = await prisma.enrollmentResult.groupBy({ by: ["offeringId", "decision", "reason"], where: { decisionRunId: runId }, _count: { _all: true } });
    const count = (offeringId: string, decision: string, reason?: string) =>
      byOffering.filter((g) => g.offeringId === offeringId && g.decision === decision && (!reason || g.reason === reason)).reduce((s, g) => s + g._count._all, 0);

    let totalEnrolled = 0;
    for (const o of body.offerings) {
      const db = await prisma.offering.findUniqueOrThrow({ where: { id: o.offeringId } });
      expect(o.seatCapacity).toBe(db.seatCapacity);
      expect(o.availableSeats, "cycle 1: available = capacity").toBe(db.seatCapacity);
      expect(o.enrolled.length).toBe(count(o.offeringId, "enrolled"));
      expect(o.rejected.length).toBe(count(o.offeringId, "rejected"));
      expect(o.rejected.filter((x: any) => x.reason === "prerequisite_not_completed").length).toBe(count(o.offeringId, "rejected", "prerequisite_not_completed"));
      expect(o.enrolled.length).toBeLessThanOrEqual(o.availableSeats);
      expect(o.remainingSeats).toBe(Math.max(0, o.availableSeats - o.enrolled.length));
      // seats are filled as long as there are eligible applicants
      const eligible = o.enrolled.length + o.rejected.filter((x: any) => x.reason === "no_seats_rank_too_low").length;
      expect(o.enrolled.length).toBe(Math.min(o.availableSeats, eligible));
      // ranking: credits desc, grade desc, submittedAt asc, student id asc; rank positions 1..n
      o.enrolled.forEach((e: any, i: number) => expect(e.rankPosition).toBe(i + 1));
      for (let i = 1; i < o.enrolled.length; i++) {
        const a = o.enrolled[i - 1];
        const b = o.enrolled[i];
        const cmp = b.completedCredits - a.completedCredits || b.gradeAverage - a.gradeAverage || Date.parse(a.submittedAt) - Date.parse(b.submittedAt) || (a.studentId < b.studentId ? -1 : 1);
        expect(cmp, `${o.disciplineCode}: rank ${i} vs ${i + 1}`).toBeLessThan(0);
      }
      totalEnrolled += o.enrolled.length;
    }
    expect(totalEnrolled).toBe(await prisma.enrollmentResult.count({ where: { decisionRunId: runId, decision: "enrolled" } }));
  });

  it("GET results: p95 ≤ 1000 ms", async () => {
    const m = await measureP95(() => sec.get(`/api/cycles/${cycleId}/results`));
    expect(m.p95, `p95 ${m.p95.toFixed(1)} ms (max ${m.max.toFixed(1)})`).toBeLessThanOrEqual(P95_MS);
  });

  it("after publication and opening cycle 2, GET /api/student/offerings lists exactly the pilot offerings with seats left; p95 ≤ 1000 ms", async () => {
    const pub = await sec.post(`/api/cycles/${cycleId}/publication`);
    expect(pub.status, pub.raw).toBe(200);
    const created = await sec.post("/api/cycles", { cycleNumber: 2, academicPeriod: PERIOD, applicationStartAt: new Date().toISOString(), applicationEndAt: new Date(Date.now() + 7 * 86_400_000).toISOString() });
    expect(created.status, created.raw).toBe(201);
    cycle2Id = created.body.id;
    const opened = await sec.patch(`/api/cycles/${cycle2Id}/status`, { status: "open_for_applications" });
    expect(opened.status, opened.raw).toBe(200);

    const enrolled = await prisma.application.groupBy({ by: ["offeringId"], where: { cycleId, status: "enrolled" }, _count: { _all: true } });
    const taken = new Map(enrolled.map((g) => [g.offeringId, g._count._all]));
    const offerings = await prisma.offering.findMany({ where: { academicPeriod: PERIOD } });
    const expected = offerings.filter((o) => o.seatCapacity - (taken.get(o.id) ?? 0) > 0).map((o) => o.id).sort();

    const r = await student.get("/api/student/offerings");
    expect(r.status).toBe(200);
    const mine = r.body.items.filter((i: any) => i.academicPeriod === PERIOD).map((i: any) => i.id).sort();
    expect(mine).toEqual(expected);
    const ids = r.body.items.map((i: any) => i.id);
    expect(new Set(ids).size).toBe(ids.length);

    const m = await measureP95(() => student.get("/api/student/offerings"));
    expect(m.p95, `p95 ${m.p95.toFixed(1)} ms (max ${m.max.toFixed(1)})`).toBeLessThanOrEqual(P95_MS);
  });
});
