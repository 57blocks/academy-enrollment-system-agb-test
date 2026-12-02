import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, PRD_COPY, bruno, makeApplication, makeClosedScenario, makeCycle, makeOffering, makePublishedEnrollment, makeStudent, prisma, secretary,
  startApp, stopApps, uid, waitForNoProcessingRun, waitForRun,
} from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  await waitForNoProcessingRun();
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);
afterEach(waitForNoProcessingRun);

const runAndWait = async (cycleId: string) => {
  const started = await sec.post(`/api/cycles/${cycleId}/decision-runs`);
  expect(started.status).toBe(202);
  return waitForRun(sec, started.body.id);
};
const snapshot = async (cycleId: string) => ({
  cycle: (await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: cycleId } })).status,
  runs: (await prisma.decisionRun.findMany({ where: { cycleId }, orderBy: { id: "asc" } })).map((r) => [r.id, r.status]),
  results: (await prisma.enrollmentResult.findMany({ where: { application: { cycleId } }, orderBy: { id: "asc" } })).map((r) => [r.id, r.decision, r.reason, r.publishedAt?.getTime() ?? null]),
  applications: (await prisma.application.findMany({ where: { cycleId }, orderBy: { id: "asc" } })).map((a) => [a.id, a.status, a.reason]),
});

describe("results, publication and rerun", () => {
  it("AT-047 on a Results Published cycle: POST publication and POST decision-runs → 409 RESULTS_LOCKED “Results are already published and locked.”; results unchanged", async () => {
    const s = await makeClosedScenario();
    await runAndWait(s.cycle.id);
    const published = await sec.post(`/api/cycles/${s.cycle.id}/publication`);
    expect(published.status).toBe(200);
    expect(published.body).toMatchObject({ cycleId: s.cycle.id, status: "results_published" });
    const before = await snapshot(s.cycle.id);
    expect(before.cycle).toBe("results_published");
    expect(before.applications.map((a) => a[1]).sort()).toEqual(["enrolled", "rejected"]);

    const again = await sec.post(`/api/cycles/${s.cycle.id}/publication`);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("RESULTS_LOCKED");
    expect(again.body.message).toBe(PRD_COPY.locked);
    const rerun = await sec.post(`/api/cycles/${s.cycle.id}/decision-runs`);
    expect(rerun.status).toBe(409);
    expect(rerun.body.code).toBe("RESULTS_LOCKED");
    expect(rerun.body.message).toBe(PRD_COPY.locked);
    expect(await snapshot(s.cycle.id)).toEqual(before);
    expect(await prisma.editLock.count()).toBe(0);
  });

  it("publishing refuses results whose seat capacity or student credits changed after the run (409 RESULTS_STALE); a rerun makes them publishable", async () => {
    const s = await makeClosedScenario({ seats: 1, applicants: [{ completedCredits: 110 }, { completedCredits: 90 }] });
    await runAndWait(s.cycle.id);
    expect((await sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 5 })).status).toBe(200);
    const seatStale = await sec.post(`/api/cycles/${s.cycle.id}/publication`);
    expect(seatStale.status).toBe(409);
    expect(seatStale.body.code).toBe("RESULTS_STALE");
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: s.cycle.id } })).status).toBe("closed");

    await runAndWait(s.cycle.id);
    await prisma.academicProfile.update({ where: { studentId: s.students[1].id }, data: { completedCredits: 200 } });
    const profileStale = await sec.post(`/api/cycles/${s.cycle.id}/publication`);
    expect(profileStale.status).toBe(409);
    expect(profileStale.body.code).toBe("RESULTS_STALE");

    await runAndWait(s.cycle.id);
    expect((await sec.post(`/api/cycles/${s.cycle.id}/publication`)).status).toBe(200);
  });

  it("publishing refuses results when a completed discipline or a prerequisite changed after the run (409 RESULTS_STALE)", async () => {
    const s = await makeClosedScenario({ seats: 5, applicants: [{ completedCredits: 110 }] });
    await runAndWait(s.cycle.id);
    const pc = `PRQ${uid().slice(0, 6)}`;
    const prereq = await prisma.discipline.create({ data: { code: pc, codeKey: pc.toLowerCase(), name: "Prereq", creditValue: 4 } });
    await prisma.disciplinePrerequisite.create({ data: { disciplineId: s.offering.disciplineId, prerequisiteId: prereq.id } });
    const res = await sec.post(`/api/cycles/${s.cycle.id}/publication`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("RESULTS_STALE");
    await runAndWait(s.cycle.id);
    expect((await sec.post(`/api/cycles/${s.cycle.id}/publication`)).status).toBe(200);
  });

  it("AT-048 completed unpublished run → correct seat capacity → rerun completes → results come only from the new run; the old run is overwritten and its result rows are deleted", async () => {
    const s = await makeClosedScenario({ seats: 1, applicants: [{ completedCredits: 110 }, { completedCredits: 90 }] });
    const first = await runAndWait(s.cycle.id);
    expect(first.status).toBe("completed_unpublished");
    expect(await prisma.enrollmentResult.count({ where: { decisionRunId: first.id, decision: "enrolled" } })).toBe(1);

    const fix = await sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 2 });
    expect(fix.status).toBe(200);
    const second = await runAndWait(s.cycle.id);
    expect(second.status).toBe("completed_unpublished");
    expect(second.id).not.toBe(first.id);

    expect((await prisma.decisionRun.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("overwritten");
    expect(await prisma.enrollmentResult.count({ where: { decisionRunId: first.id } })).toBe(0);
    const results = await sec.get(`/api/cycles/${s.cycle.id}/results`);
    expect(results.status).toBe(200);
    expect(results.body.latestRun.id).toBe(second.id);
    const block = results.body.offerings.find((o: any) => o.offeringId === s.offering.id);
    expect(block.enrolled).toHaveLength(2); // both fit now: only the new run's decisions are shown
    expect(block.rejected).toHaveLength(0);
    expect(await prisma.enrollmentResult.count({ where: { application: { cycleId: s.cycle.id } } })).toBe(2);
  });

  it("AT-050 GET /api/cycles/:id/results after a run lists per offering enrolled rows with rankPosition, rejected rows with reason, availableSeats and remainingSeats; the student's GET shows status decision_pending", async () => {
    const s = await makeClosedScenario({ seats: 2, applicants: [{ completedCredits: 900 }, { completedCredits: 800 }, { completedCredits: 700 }] }); // far above seed Bruno
    const brunoApp = await makeApplication({ studentId: "S002", offeringId: s.offering.id, cycleId: s.cycle.id }); // seed Bruno: complete profile, lowest priority
    const done = await runAndWait(s.cycle.id);
    expect(done.status).toBe("completed_unpublished");

    const res = await sec.get(`/api/cycles/${s.cycle.id}/results`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ cycleId: s.cycle.id, cycleStatus: "closed", latestRun: { id: done.id, status: "completed_unpublished" } });
    const block = res.body.offerings.find((o: any) => o.offeringId === s.offering.id);
    expect(block.seatCapacity).toBe(2);
    expect(block.availableSeats).toBe(2);
    expect(block.remainingSeats).toBe(0);
    expect(block.enrolled.map((e: any) => [e.studentId, e.rankPosition])).toEqual([[s.students[0].id, 1], [s.students[1].id, 2]]);
    for (const e of block.enrolled) expect(e).toEqual(expect.objectContaining({ applicationId: expect.any(String), name: expect.any(String), completedCredits: expect.any(Number), gradeAverage: expect.any(Number), submittedAt: expect.any(String) }));
    expect(block.rejected.map((r: any) => [r.studentId, r.reason, r.rankPosition])).toEqual([
      [s.students[2].id, "no_seats_rank_too_low", 3],
      ["S002", "no_seats_rank_too_low", 4],
    ]);

    const student: Client = await bruno(app);
    const mine = await student.get("/api/student/applications");
    expect(mine.body.items.find((a: any) => a.id === brunoApp.id)).toMatchObject({ status: "decision_pending", reason: null });
  });

  it("AT-051 capacity 2 fully enrolled by a published cycle 1 → cycle 2 enrolls nobody and rejects its applicants no_seats_rank_too_low; with 1 enrolled earlier, at most 1 enrolled in cycle 2", async () => {
    for (const earlier of [2, 1]) {
      const period = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period, seatCapacity: 2 });
      const first = await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "results_published" });
      for (let i = 0; i < earlier; i++) await makePublishedEnrollment({ cycleId: first.id, offeringId: offering.id, studentId: (await makeStudent()).id });
      const second = await makeCycle({ academicPeriod: period, cycleNumber: 2, status: "closed" });
      const applicants = [];
      for (const credits of [120, 100, 80]) {
        const st = await makeStudent({ profile: { completedCredits: credits, gradeAverage: 8 } });
        applicants.push(await makeApplication({ studentId: st.id, offeringId: offering.id, cycleId: second.id }));
      }
      const done = await runAndWait(second.id);
      expect(done.status).toBe("completed_unpublished");
      const results = await prisma.enrollmentResult.findMany({ where: { decisionRunId: done.id } });
      expect(results).toHaveLength(3);
      const enrolled = results.filter((r) => r.decision === "enrolled");
      expect(enrolled.length).toBe(2 - earlier);
      for (const r of results.filter((x) => x.decision === "rejected")) expect(r.reason).toBe("no_seats_rank_too_low");
    }
  });

  it("after a failed rerun the earlier unpublished results stay listed and resultsRunStatus says completed_unpublished", async () => {
    const s = await makeClosedScenario({ seats: 2, applicants: [{ completedCredits: 900 }] });
    const done = await runAndWait(s.cycle.id);
    expect(done.status).toBe("completed_unpublished");
    await prisma.decisionRun.create({ data: { cycleId: s.cycle.id, status: "failed", triggeredById: "SEC001", failureMessage: "boom", startedAt: new Date(Date.now() + 1000) } });
    const res = await sec.get(`/api/cycles/${s.cycle.id}/results`);
    expect(res.body.latestRun.status).toBe("failed");
    expect(res.body.resultsRunStatus).toBe("completed_unpublished");
  });
});
