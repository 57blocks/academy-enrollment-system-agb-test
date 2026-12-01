/**
 * Concurrency — the same create/submit request fired 10 times in parallel takes effect exactly once and never answers 5xx.
 * Judged on the database's final state (row counts, audit entries), not on which response came first.
 * Each case repeats for roundsOf(10) rounds on fresh data.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, bruno, closeCreatedOpenCycles, makeClosedScenario, makeCycle, makeDiscipline, makeOffering, makeStudent, prisma, secretary, startApp,
  stopApps, uid, waitForNoProcessingRun, waitForRun,
} from "../../test/helpers";
import { jittered, no5xx, roundsOf } from "./load-helpers";

const PARALLEL = 10;
const ROUNDS = () => roundsOf(10);

let app: FastifyInstance;
let sec: Client;
let student: Client;
beforeAll(async () => {
  await waitForNoProcessingRun();
  // the run stays `processing` well past the 10-request burst, so a second 202 can only be a duplicate (not a legitimate rerun)
  app = await startApp({ decisionJobDelayMs: 500 });
  sec = await secretary(app);
  student = await bruno(app);
});
afterAll(async () => {
  await waitForNoProcessingRun();
  await closeCreatedOpenCycles();
  await stopApps();
});
afterEach(waitForNoProcessingRun);

const times = <T>(fn: () => Promise<T>) => Promise.all(Array.from({ length: PARALLEL }, () => jittered(fn, 10)));
const statuses = (rs: { status: number }[]) => rs.map((r) => r.status).sort().join(",");

describe("same request ×10 in parallel → takes effect once, no 5xx", () => {
  it("POST /api/disciplines (same code)", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const code = `ID${uid()}`.toUpperCase();
      const rs = await times(() => sec.post("/api/disciplines", { code, name: `Idem ${code}`, creditValue: 3, prerequisiteIds: [] }));
      no5xx(rs, `round ${i}`);
      expect(await prisma.discipline.count({ where: { codeKey: code.toLowerCase() } }), `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(rs.filter((r) => r.status === 201).length, `round ${i}: ${statuses(rs)}`).toBe(1);
    }
  });

  it("POST /api/offerings (same discipline, period, section)", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const d = await makeDiscipline();
      const period = `P${uid()}`;
      const rs = await times(() => sec.post("/api/offerings", { disciplineId: d.id, academicPeriod: period, sectionCode: "A", seatCapacity: 3 }));
      no5xx(rs, `round ${i}`);
      expect(await prisma.offering.count({ where: { disciplineId: d.id, academicPeriod: period } }), `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(rs.filter((r) => r.status === 201).length, `round ${i}: ${statuses(rs)}`).toBe(1);
    }
  });

  it("POST /api/cycles (same period and cycle number)", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const body = { cycleNumber: 1, academicPeriod: period, applicationStartAt: new Date().toISOString(), applicationEndAt: new Date(Date.now() + 86_400_000).toISOString() };
      const rs = await times(() => sec.post("/api/cycles", body));
      no5xx(rs, `round ${i}`);
      expect(await prisma.enrollmentCycle.count({ where: { academicPeriod: period } }), `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(rs.filter((r) => r.status === 201).length, `round ${i}: ${statuses(rs)}`).toBe(1);
    }
  });

  it("PATCH /api/cycles/:id/status → open (same cycle)", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      await makeOffering({ academicPeriod: period });
      const cycle = await makeCycle({ academicPeriod: period });
      const rs = await times(() => sec.patch(`/api/cycles/${cycle.id}/status`, { status: "open_for_applications" }));
      no5xx(rs, `round ${i}`);
      expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: cycle.id } })).status).toBe("open_for_applications");
      // close it again so the seed's open cycle stays the only one
      await prisma.enrollmentCycle.update({ where: { id: cycle.id }, data: { status: "closed" } });
      expect(rs.filter((r) => r.status === 200).length, `round ${i}: ${statuses(rs)}`).toBe(1);
    }
  });

  it("POST /api/student/applications (same offering)", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period });
      const cycle = await makeCycle({ academicPeriod: period, status: "open_for_applications" });
      const rs = await times(() => student.post("/api/student/applications", { offeringId: offering.id }));
      no5xx(rs, `round ${i}`);
      const apps = await prisma.application.findMany({ where: { cycleId: cycle.id } });
      expect(apps.length, `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(apps[0].status).toBe("submitted");
      expect(await prisma.auditLogEntry.count({ where: { actionType: "application_submitted", objectId: apps[0].id } })).toBe(1);
      expect(rs.filter((r) => r.status === 201).length, `round ${i}: ${statuses(rs)}`).toBe(1);
      for (const r of rs.filter((x) => x.status !== 201)) expect(r.body.message).toBe("You already have an active application for this offering.");
    }
  });

  it("POST /api/student/applications/:id/cancellation (same application) → canceled once, one audit entry", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period });
      await makeCycle({ academicPeriod: period, status: "open_for_applications" });
      const applied = await student.post("/api/student/applications", { offeringId: offering.id });
      expect(applied.status, applied.raw).toBe(201);
      const rs = await times(() => student.post(`/api/student/applications/${applied.body.id}/cancellation`));
      no5xx(rs, `round ${i}`);
      const row = await prisma.application.findUniqueOrThrow({ where: { id: applied.body.id } });
      expect(row.status).toBe("canceled");
      expect(await prisma.auditLogEntry.count({ where: { actionType: "application_canceled", objectId: row.id } }), `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(rs.every((r) => r.status === 200), `round ${i}: ${statuses(rs)}`).toBe(true);
    }
  });

  it("POST /api/cycles/:id/decision-runs (same cycle) → one run, the others 409", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const s = await makeClosedScenario({ seats: 1 });
      const rs = await times(() => sec.post(`/api/cycles/${s.cycle.id}/decision-runs`));
      no5xx(rs, `round ${i}`);
      const first = rs.find((r) => r.status === 202);
      expect(first, `round ${i}: ${statuses(rs)}`).toBeDefined();
      expect((await prisma.decisionRun.findUniqueOrThrow({ where: { id: first!.body.id } })).status, "run finished during the burst — raise decisionJobDelayMs").toBe("processing");
      const runs = await prisma.decisionRun.findMany({ where: { cycleId: s.cycle.id } });
      expect(runs.length, `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(rs.filter((r) => r.status === 202).length, `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(await prisma.auditLogEntry.count({ where: { objectId: runs[0].id } })).toBe(1);
      await waitForRun(sec, runs[0].id);
    }
  });

  it("POST /api/cycles/:id/publication (same cycle) → published once, one audit entry, the others 409", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const s = await makeClosedScenario({ seats: 1 });
      const run = await sec.post(`/api/cycles/${s.cycle.id}/decision-runs`);
      expect(run.status, run.raw).toBe(202);
      await waitForRun(sec, run.body.id);
      const rs = await times(() => sec.post(`/api/cycles/${s.cycle.id}/publication`));
      no5xx(rs, `round ${i}`);
      expect(rs.filter((r) => r.status === 200).length, `round ${i}: ${statuses(rs)}`).toBe(1);
      expect(await prisma.auditLogEntry.count({ where: { actionType: "results_published", objectId: s.cycle.id } })).toBe(1);
      expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: s.cycle.id } })).status).toBe("results_published");
      for (const r of rs.filter((x) => x.status !== 200)) expect(r.body.message).toBe("Results are already published and locked.");
    }
  });

  it("PUT /api/students/:id/academic-profile (same content) → one change, one audit entry per changed field", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const s = await makeStudent({ profile: { completedCredits: 10, gradeAverage: 5 } });
      const rs = await times(() => sec.put(`/api/students/${s.id}/academic-profile`, { completedCredits: 77, gradeAverage: 8.25, completedDisciplineIds: [] }));
      no5xx(rs, `round ${i}`);
      expect(rs.every((r) => r.status === 200), `round ${i}: ${statuses(rs)}`).toBe(true);
      const p = await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: s.id } });
      expect(p.completedCredits).toBe(77);
      expect(Number(p.gradeAverage)).toBe(8.25);
      expect(await prisma.auditLogEntry.count({ where: { objectId: s.id, actionType: "completed_credits_changed" } }), `round ${i}`).toBe(1);
      expect(await prisma.auditLogEntry.count({ where: { objectId: s.id, actionType: "grade_average_changed" } }), `round ${i}`).toBe(1);
    }
  });

  it("PATCH /api/offerings/:id (same seat capacity) → one change, one audit entry", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const o = await makeOffering({ academicPeriod: `P${uid()}`, seatCapacity: 2 });
      const rs = await times(() => sec.patch(`/api/offerings/${o.id}`, { seatCapacity: 9 }));
      no5xx(rs, `round ${i}`);
      expect(rs.every((r) => r.status === 200), `round ${i}: ${statuses(rs)}`).toBe(true);
      expect((await prisma.offering.findUniqueOrThrow({ where: { id: o.id } })).seatCapacity).toBe(9);
      expect(await prisma.auditLogEntry.count({ where: { objectId: o.id, actionType: "seat_capacity_changed" } }), `round ${i}`).toBe(1);
    }
  });
});
