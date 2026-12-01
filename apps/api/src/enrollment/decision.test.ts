import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, PRD_COPY, makeClosedScenario, makeResult, makeRun, makeStudent, prisma, secretary,
  startApp, stopApps, waitForNoProcessingRun, waitForRun,
} from "../../test/helpers";
import { runDecisionWatchdog } from "./decision.service";

let slowApp: FastifyInstance; // decision job starts 400 ms after the 202, so "processing" is observable
let sec: Client;
beforeAll(async () => {
  await waitForNoProcessingRun();
  slowApp = await startApp({ decisionJobDelayMs: 400 });
  sec = await secretary(slowApp);
});
afterAll(stopApps);
afterEach(async () => {
  await waitForNoProcessingRun(); // the global lock must be free for the next test
});

const run = (c: Client, cycleId: string) => c.post(`/api/cycles/${cycleId}/decision-runs`);
const cycleStatus = async (id: string) => (await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id } })).status;

describe("decision runs", () => {
  it("AT-033 POST /api/cycles/:id/decision-runs → 202 processing and cycle decision_processing; polling reaches completed_unpublished and the cycle is closed again", async () => {
    const s = await makeClosedScenario({ seats: 1, applicants: [{ completedCredits: 110 }, { completedCredits: 90 }] });
    const res = await run(sec, s.cycle.id);
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ cycleId: s.cycle.id, status: "processing", completedAt: null, failureMessage: null });
    expect(await cycleStatus(s.cycle.id)).toBe("decision_processing");
    expect(await prisma.editLock.count()).toBe(1);

    const done = await waitForRun(sec, res.body.id);
    expect(done.status).toBe("completed_unpublished");
    expect(done.completedAt).not.toBeNull();
    expect(await cycleStatus(s.cycle.id)).toBe("closed");
    expect(await prisma.editLock.count()).toBe(0);
    const results = await prisma.enrollmentResult.findMany({ where: { decisionRunId: res.body.id }, orderBy: { rankPosition: "asc" } });
    expect(results.map((r) => [r.studentId, r.decision, r.reason, r.rankPosition])).toEqual([
      [s.students[0].id, "enrolled", "enrolled", 1],
      [s.students[1].id, "rejected", "no_seats_rank_too_low", 2],
    ]);
    // unpublished: applications are untouched until publication (DEC-012)
    expect(await prisma.application.count({ where: { cycleId: s.cycle.id, status: "submitted" } })).toBe(2);
  });

  it("AT-034 an unresolved applicant → 409 UNRESOLVED_ACADEMIC_DATA “Resolve all student academic data before running the decision.” and no run row; a needs-review student without an application does not block; an applicant with no profile blocks", async () => {
    const blocked = await makeClosedScenario({ applicants: [{ completedCredits: 100 }, { completedCredits: null }] });
    const res = await run(sec, blocked.cycle.id);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("UNRESOLVED_ACADEMIC_DATA");
    expect(res.body.message).toBe(PRD_COPY.unresolved);
    expect(await prisma.decisionRun.count({ where: { cycleId: blocked.cycle.id } })).toBe(0);
    expect(await prisma.editLock.count()).toBe(0); // no lock left behind
    expect(await cycleStatus(blocked.cycle.id)).toBe("closed");

    const noProfile = await makeClosedScenario({ applicants: [{ completedCredits: 100 }, { profile: null }] });
    const missing = await run(sec, noProfile.cycle.id);
    expect(missing.status).toBe(409);
    expect(missing.body.code).toBe("UNRESOLVED_ACADEMIC_DATA");
    expect(await prisma.decisionRun.count({ where: { cycleId: noProfile.cycle.id } })).toBe(0);

    const fine = await makeClosedScenario({ applicants: [{ completedCredits: 100 }] });
    await makeStudent({ profile: { completedCredits: null, gradeAverage: null } }); // needs review, but never applied
    const started = await run(sec, fine.cycle.id);
    expect(started.status).toBe(202);
    await waitForRun(sec, started.body.id);
  });

  it("AT-037 POST decision-runs while a run is processing → 409 DECISION_ALREADY_PROCESSING; two simultaneous POSTs → exactly one 202", async () => {
    const first = await makeClosedScenario();
    const started = await run(sec, first.cycle.id);
    expect(started.status).toBe(202);
    const again = await run(sec, first.cycle.id);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("DECISION_ALREADY_PROCESSING");
    expect(again.body.message).toBe(PRD_COPY.alreadyProcessing);
    // a different Closed cycle cannot start while any run is processing (one processing run system-wide)
    const other = await makeClosedScenario();
    const blocked = await run(sec, other.cycle.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe("DECISION_ALREADY_PROCESSING");
    expect(await prisma.decisionRun.count({ where: { cycleId: first.cycle.id } })).toBe(1);
    await waitForRun(sec, started.body.id);

    const race = await makeClosedScenario();
    const [a, b] = await Promise.all([run(sec, race.cycle.id), run(sec, race.cycle.id)]);
    expect([a.status, b.status].sort()).toEqual([202, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body.code).toBe("DECISION_ALREADY_PROCESSING");
    expect(await prisma.decisionRun.count({ where: { cycleId: race.cycle.id } })).toBe(1);
    await waitForRun(sec, (a.status === 202 ? a : b).body.id);
  });
});

describe("decision run failure and recovery", () => {
  it("AT-038 engine throws (injected fault) → run failed with failureMessage, cycle closed, edit_locks empty, earlier completed_unpublished results unchanged", async () => {
    const faulty = await startApp({
      allocate: () => {
        throw new Error("injected engine fault");
      },
    });
    const client = await secretary(faulty);
    const s = await makeClosedScenario();
    const earlier = await makeRun({ cycleId: s.cycle.id, status: "completed_unpublished", startedAt: new Date(Date.now() - 3_600_000) });
    await makeResult({ decisionRunId: earlier.id, applicationId: s.applications[0].id, studentId: s.students[0].id, offeringId: s.offering.id, decision: "enrolled", reason: "enrolled", rankPosition: 1 });
    const resultsBefore = await prisma.enrollmentResult.findMany({ where: { decisionRunId: earlier.id } });

    const started = await run(client, s.cycle.id);
    expect(started.status).toBe(202);
    const done = await waitForRun(client, started.body.id);
    expect(done.status).toBe("failed");
    expect(done.failureMessage).toBeTruthy();
    expect(await cycleStatus(s.cycle.id)).toBe("closed");
    expect(await prisma.editLock.count()).toBe(0);
    const earlierAfter = await prisma.decisionRun.findUniqueOrThrow({ where: { id: earlier.id } });
    expect(earlierAfter.status).toBe("completed_unpublished");
    expect(await prisma.enrollmentResult.findMany({ where: { decisionRunId: earlier.id } })).toEqual(resultsBefore);
    expect(await prisma.enrollmentResult.count({ where: { decisionRunId: started.body.id } })).toBe(0);
    // Run Decision is available again (cycle closed, no lock): a fault-free app can run it
    const retry = await run(sec, s.cycle.id);
    expect(retry.status).toBe(202);
    await waitForRun(sec, retry.body.id);
  });

  it("AT-039 watchdog with a fake clock: run started 10 min 1 s ago → failed and lock released; started 9 min 59 s ago → still processing (no real waiting)", async () => {
    const now = new Date();
    const stale = await makeClosedScenario();
    const staleRun = await makeRun({ cycleId: stale.cycle.id, status: "processing", startedAt: new Date(now.getTime() - 601_000) });
    await prisma.enrollmentCycle.update({ where: { id: stale.cycle.id }, data: { status: "decision_processing" } });
    await prisma.editLock.create({ data: { id: "global", decisionRunId: staleRun.id } });

    await runDecisionWatchdog(now);
    const failed = await prisma.decisionRun.findUniqueOrThrow({ where: { id: staleRun.id } });
    expect(failed.status).toBe("failed");
    expect(failed.failureMessage).toBeTruthy();
    expect(await prisma.editLock.count()).toBe(0);
    expect(await cycleStatus(stale.cycle.id)).toBe("closed");

    const fresh = await makeClosedScenario();
    const freshRun = await makeRun({ cycleId: fresh.cycle.id, status: "processing", startedAt: new Date(now.getTime() - 599_000) });
    await prisma.enrollmentCycle.update({ where: { id: fresh.cycle.id }, data: { status: "decision_processing" } });
    await prisma.editLock.create({ data: { id: "global", decisionRunId: freshRun.id } });
    try {
      await runDecisionWatchdog(now);
      expect((await prisma.decisionRun.findUniqueOrThrow({ where: { id: freshRun.id } })).status).toBe("processing");
      expect(await prisma.editLock.count()).toBe(1);
      expect(await cycleStatus(fresh.cycle.id)).toBe("decision_processing");
    } finally {
      await runDecisionWatchdog(new Date(now.getTime() + 3_600_000)); // release it for the other tests
    }
    expect(await prisma.editLock.count()).toBe(0);
  });

  it("AT-086 a run left processing 11 minutes ago with the edit lock held → on API startup the run is failed, the lock released and the cycle closed", async () => {
    await waitForNoProcessingRun();
    const s = await makeClosedScenario();
    const stuck = await makeRun({ cycleId: s.cycle.id, status: "processing", startedAt: new Date(Date.now() - 11 * 60_000) });
    await prisma.enrollmentCycle.update({ where: { id: s.cycle.id }, data: { status: "decision_processing" } });
    await prisma.editLock.create({ data: { id: "global", decisionRunId: stuck.id } });

    await startApp(); // a fresh process start: the watchdog runs on ready
    const recovered = await prisma.decisionRun.findUniqueOrThrow({ where: { id: stuck.id } });
    expect(recovered.status).toBe("failed");
    expect(recovered.failureMessage).toBeTruthy();
    expect(await prisma.editLock.count()).toBe(0);
    expect(await cycleStatus(s.cycle.id)).toBe("closed");
  });
});
