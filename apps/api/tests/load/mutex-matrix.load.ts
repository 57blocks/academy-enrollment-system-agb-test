/**
 * Concurrency — the mutual-exclusion matrix. Every blocking state × every write it must block; one case per pair.
 * Each case: fresh data, both requests in parallel with random jitter, roundsOf(20) rounds; judged on the database's
 * final state (not on which response arrived first). No response may be 5xx.
 *
 * Blocking states (PRD + .ab/questions.json):
 *  - Decision Processing (Q-019 / EH002: all setup and preload edits are locked while any run is processing;
 *    DEC-009: at most one processing run) × POST/PATCH disciplines, POST/PATCH offerings, POST/PATCH cycles,
 *    PATCH cycle status, PUT academic profile (ranking change and "make unresolved"), POST decision run (other cycle).
 *  - Cycle no longer Open (Q-003, EH006, US005) × POST application, POST cancellation.
 *  - Results Published (F008, EH004) × POST decision run (rerun); and its mirror Decision Processing × publish.
 *  - Offering already has applications (OFFERING_IN_USE) × PATCH offering period — an application must always belong to
 *    a cycle of its offering's period (Q-004).
 *  - Cycle no longer Draft/Setup (Q-030) × PATCH cycle fields.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, bruno, closeCreatedOpenCycles, makeClosedScenario, makeCycle, makeDiscipline, makeOffering, prisma, secretary,
  startApp, stopApps, uid, waitForNoProcessingRun,
} from "../../test/helpers";
import { jittered, no5xx, roundsOf } from "./load-helpers";

const ROUNDS = () => roundsOf(20);
const JOB_DELAY_MS = 120; // keeps each run in `processing` long enough to overlap with the parallel write

let app: FastifyInstance;
let sec: Client;
let student: Client;
const openedCycles: string[] = [];

beforeAll(async () => {
  await waitForNoProcessingRun();
  app = await startApp({ decisionJobDelayMs: JOB_DELAY_MS });
  sec = await secretary(app);
  student = await bruno(app);
});
afterAll(async () => {
  await waitForNoProcessingRun();
  await closeCreatedOpenCycles();
  if (openedCycles.length) await prisma.enrollmentCycle.updateMany({ where: { id: { in: openedCycles }, status: "open_for_applications" }, data: { status: "closed" } });
  await stopApps();
});
afterEach(waitForNoProcessingRun);

const race = <A, B>(a: () => Promise<A>, b: () => Promise<B>) => Promise.all([jittered(a, 20), jittered(b, 20)]);
const startRun = (cycleId: string) => sec.post(`/api/cycles/${cycleId}/decision-runs`);
const resultsOf = async (cycleId: string) => {
  const run = await prisma.decisionRun.findFirst({ where: { cycleId, status: "completed_unpublished" }, orderBy: { startedAt: "desc" } });
  return run ? prisma.enrollmentResult.findMany({ where: { decisionRunId: run.id } }) : [];
};

// =================================================================================================
describe("Decision Processing × setup/preload writes (Q-019)", () => {
  /** Common shape: closed scenario (2 applicants, 1 seat) → race(run start, write) → wait → judge. */
  async function processingRound(i: number, write: (s: Awaited<ReturnType<typeof makeClosedScenario>>) => Promise<{ status: number; raw: string }>) {
    const s = await makeClosedScenario({ seats: 1, applicants: [{ completedCredits: 110 }, { completedCredits: 90 }] });
    const [run, w] = await race(() => startRun(s.cycle.id), () => write(s));
    no5xx([run, w], `round ${i}`);
    expect([200, 201, 423], `round ${i}: write ${w.status} ${w.raw.slice(0, 200)}`).toContain(w.status);
    await waitForNoProcessingRun();
    return { s, run, w };
  }

  it("× POST /api/disciplines → created only when not refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const code = `MX${uid()}`.toUpperCase();
      const { w } = await processingRound(i, () => sec.post("/api/disciplines", { code, name: `Mx ${code}`, creditValue: 3, prerequisiteIds: [] }));
      expect(await prisma.discipline.count({ where: { codeKey: code.toLowerCase() } }), `round ${i}`).toBe(w.status === 201 ? 1 : 0);
    }
  });

  it("× PATCH /api/disciplines/:id prerequisites → the run's result always reflects the committed prerequisite list", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const extra = await makeDiscipline(); // no applicant has completed it
      const { s, run } = await processingRound(i, (s) => sec.patch(`/api/disciplines/${s.discipline.id}`, { prerequisiteIds: [extra.id] }));
      expect(run.status, `round ${i}: ${run.raw}`).toBe(202);
      const hasPrereq = (await prisma.disciplinePrerequisite.count({ where: { disciplineId: s.discipline.id } })) === 1;
      const results = await resultsOf(s.cycle.id);
      expect(results.length, `round ${i}`).toBe(2);
      const enrolled = results.filter((r) => r.decision === "enrolled").length;
      // committed prerequisite ⇒ the run saw it (nobody eligible); otherwise one seat is filled
      expect(enrolled, `round ${i}: prerequisite committed=${hasPrereq} but run enrolled ${enrolled}`).toBe(hasPrereq ? 0 : 1);
    }
  });

  it("× POST /api/offerings (in the period being decided) → created only when not refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const d = await makeDiscipline();
      let period = "";
      const { w } = await processingRound(i, (s) => {
        period = s.period;
        return sec.post("/api/offerings", { disciplineId: d.id, academicPeriod: s.period, sectionCode: "Z", seatCapacity: 4 });
      });
      expect(await prisma.offering.count({ where: { disciplineId: d.id, academicPeriod: period } }), `round ${i}`).toBe(w.status === 201 ? 1 : 0);
    }
  });

  it("× PATCH /api/offerings/:id seat capacity → the run's enrolled count always equals the committed capacity", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const { s, run, w } = await processingRound(i, (s) => sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 2 }));
      expect(run.status, `round ${i}: ${run.raw}`).toBe(202);
      const capacity = (await prisma.offering.findUniqueOrThrow({ where: { id: s.offering.id } })).seatCapacity;
      expect(capacity, `round ${i}`).toBe(w.status === 200 ? 2 : 1);
      const enrolled = (await resultsOf(s.cycle.id)).filter((r) => r.decision === "enrolled").length;
      expect(enrolled, `round ${i}: capacity ${capacity} committed but run enrolled ${enrolled}`).toBe(capacity);
    }
  });

  it("× POST /api/cycles → created only when not refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const body = { cycleNumber: 1, academicPeriod: period, applicationStartAt: new Date().toISOString(), applicationEndAt: new Date(Date.now() + 86_400_000).toISOString() };
      const { w } = await processingRound(i, () => sec.post("/api/cycles", body));
      expect(await prisma.enrollmentCycle.count({ where: { academicPeriod: period } }), `round ${i}`).toBe(w.status === 201 ? 1 : 0);
    }
  });

  it("× PATCH /api/cycles/:id fields (a draft cycle) → changed only when not refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const draft = await makeCycle({ academicPeriod: `P${uid()}` });
      const newEnd = new Date(draft.applicationEndAt.getTime() + 3_600_000);
      const { w } = await processingRound(i, () => sec.patch(`/api/cycles/${draft.id}`, { applicationEndAt: newEnd.toISOString() }));
      const after = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: draft.id } });
      expect(after.applicationEndAt.getTime(), `round ${i}`).toBe(w.status === 200 ? newEnd.getTime() : draft.applicationEndAt.getTime());
    }
  });

  it("× PATCH /api/cycles/:id/status open (a draft cycle) → opened only when not refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      await makeOffering({ academicPeriod: period });
      const draft = await makeCycle({ academicPeriod: period });
      openedCycles.push(draft.id);
      const { w } = await processingRound(i, () => sec.patch(`/api/cycles/${draft.id}/status`, { status: "open_for_applications" }));
      const after = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: draft.id } });
      expect(after.status, `round ${i}`).toBe(w.status === 200 ? "open_for_applications" : "draft_setup");
      await prisma.enrollmentCycle.updateMany({ where: { id: draft.id, status: "open_for_applications" }, data: { status: "closed" } });
    }
  });

  it("× PUT /api/students/:id/academic-profile (ranking change) → the run's snapshot always equals the committed profile", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const { s, run } = await processingRound(i, (s) => sec.put(`/api/students/${s.students[1].id}/academic-profile`, { completedCredits: 200, gradeAverage: 8, completedDisciplineIds: [] }));
      expect(run.status, `round ${i}: ${run.raw}`).toBe(202);
      const credits = (await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: s.students[1].id } })).completedCredits;
      const results = await resultsOf(s.cycle.id);
      const snap = results.find((r) => r.studentId === s.students[1].id)!;
      expect(snap.priorityCompletedCredits, `round ${i}: profile has ${credits} but the run ranked with ${snap.priorityCompletedCredits}`).toBe(credits);
      const winner = results.find((r) => r.decision === "enrolled")!.studentId;
      expect(winner, `round ${i}`).toBe(credits === 200 ? s.students[1].id : s.students[0].id);
    }
  });

  it("× PUT /api/students/:id/academic-profile (make unresolved) → never an unresolved applicant in a cycle that got a run", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const { s, run, w } = await processingRound(i, (s) => sec.put(`/api/students/${s.students[1].id}/academic-profile`, { completedCredits: null, gradeAverage: 8, completedDisciplineIds: [] }));
      expect([202, 409], `round ${i}: run ${run.raw}`).toContain(run.status);
      const unresolved = (await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: s.students[1].id } })).reviewStatus === "needs_secretary_review";
      expect(unresolved, `round ${i}`).toBe(w.status === 200);
      const runs = await prisma.decisionRun.findMany({ where: { cycleId: s.cycle.id } });
      // EH001: unresolved data blocks the run; once the run holds the lock, the profile edit is refused
      expect(unresolved && runs.length > 0, `round ${i}: unresolved profile AND run(s) ${runs.map((r) => r.status).join(",")}`).toBe(false);
      if (unresolved) expect(run.body.message).toBe("Resolve all student academic data before running the decision.");
    }
  });

  it("× POST /api/cycles/:id/decision-runs on another cycle → two runs never overlap (DEC-009)", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const a = await makeClosedScenario({ seats: 1 });
      const b = await makeClosedScenario({ seats: 1 });
      const [ra, rb] = await race(() => startRun(a.cycle.id), () => startRun(b.cycle.id));
      no5xx([ra, rb], `round ${i}`);
      await waitForNoProcessingRun();
      const runs = await prisma.decisionRun.findMany({ where: { cycleId: { in: [a.cycle.id, b.cycle.id] } }, orderBy: { startedAt: "asc" } });
      expect(runs.length, `round ${i}: ${ra.status}/${rb.status}`).toBeGreaterThanOrEqual(1);
      for (let k = 1; k < runs.length; k++) {
        const prev = runs[k - 1];
        expect(prev.completedAt, `round ${i}`).not.toBeNull();
        expect(runs[k].startedAt.getTime(), `round ${i}: run ${k + 1} started while run ${k} was processing`).toBeGreaterThanOrEqual(prev.completedAt!.getTime());
      }
      for (const r of [ra, rb].filter((x) => x.status !== 202)) expect(r.body.message).toBe("Decision processing is already in progress.");
    }
  });
});

// =================================================================================================
describe("Cycle no longer Open × student writes (Q-003, EH006)", () => {
  it("close ∥ POST application → an application exists only if it was accepted; afterwards applying is refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period });
      const cycle = await makeCycle({ academicPeriod: period, status: "open_for_applications" });
      const [close, apply] = await race(() => sec.patch(`/api/cycles/${cycle.id}/status`, { status: "closed" }), () => student.post("/api/student/applications", { offeringId: offering.id }));
      no5xx([close, apply], `round ${i}`);
      expect(close.status, `round ${i}: ${close.raw}`).toBe(200);
      const count = await prisma.application.count({ where: { cycleId: cycle.id } });
      expect(count, `round ${i}: apply ${apply.status}`).toBe(apply.status === 201 ? 1 : 0);
      if (apply.status !== 201) expect(apply.body.message).toBe("Applications are not open for this cycle.");
      expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: cycle.id } })).status).toBe("closed");
      const late = await student.post("/api/student/applications", { offeringId: offering.id });
      expect(late.status, `round ${i}`).toBe(409);
      expect(await prisma.application.count({ where: { cycleId: cycle.id } })).toBe(count);
    }
  });

  it("close ∥ POST cancellation → canceled only if accepted; afterwards cancel is refused", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period });
      const cycle = await makeCycle({ academicPeriod: period, status: "open_for_applications" });
      const applied = await student.post("/api/student/applications", { offeringId: offering.id });
      expect(applied.status, applied.raw).toBe(201);
      const [close, cancel] = await race(() => sec.patch(`/api/cycles/${cycle.id}/status`, { status: "closed" }), () => student.post(`/api/student/applications/${applied.body.id}/cancellation`));
      no5xx([close, cancel], `round ${i}`);
      expect(close.status, `round ${i}: ${close.raw}`).toBe(200);
      const row = await prisma.application.findUniqueOrThrow({ where: { id: applied.body.id } });
      expect(row.status, `round ${i}: cancel ${cancel.status}`).toBe(cancel.status === 200 ? "canceled" : "submitted");
      expect(await prisma.auditLogEntry.count({ where: { actionType: "application_canceled", objectId: row.id } })).toBe(row.status === "canceled" ? 1 : 0);
      if (row.status === "submitted") {
        const late = await student.post(`/api/student/applications/${row.id}/cancellation`);
        expect(late.status, `round ${i}`).toBe(409);
        expect((await prisma.application.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("submitted");
      }
    }
  });
});

// =================================================================================================
describe("Results Published × rerun, and Decision Processing × publish (F008, EH004)", () => {
  it("publish ∥ POST decision-runs (rerun) → either published with the single first run, or a rerun with nothing published", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const s = await makeClosedScenario({ seats: 1 });
      const first = await startRun(s.cycle.id);
      expect(first.status, first.raw).toBe(202);
      await waitForNoProcessingRun();
      const [pub, rerun] = await race(() => sec.post(`/api/cycles/${s.cycle.id}/publication`), () => startRun(s.cycle.id));
      no5xx([pub, rerun], `round ${i}`);
      await waitForNoProcessingRun();
      const cycle = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: s.cycle.id } });
      const runs = await prisma.decisionRun.findMany({ where: { cycleId: s.cycle.id }, orderBy: { startedAt: "asc" } });
      const label = `round ${i}: publication ${pub.status} / rerun ${rerun.status} → cycle ${cycle.status}, runs ${runs.map((r) => r.status).join(",")}`;
      if (cycle.status === "results_published") {
        expect(runs.map((r) => r.status), label).toEqual(["published"]);
        // applications carry the published run's decisions
        const results = await prisma.enrollmentResult.findMany({ where: { decisionRunId: runs[0].id } });
        for (const r of results) {
          const a = await prisma.application.findUniqueOrThrow({ where: { id: r.applicationId } });
          expect(a.status, label).toBe(r.decision);
        }
      } else {
        expect(cycle.status, label).toBe("closed");
        expect(runs.map((r) => r.status), label).toEqual(["overwritten", "completed_unpublished"]);
        expect(await prisma.application.count({ where: { cycleId: s.cycle.id, status: { in: ["enrolled", "rejected"] } } }), label).toBe(0);
      }
    }
  });
});

// =================================================================================================
describe("Offering has applications × PATCH offering period (OFFERING_IN_USE, Q-004)", () => {
  it("POST application ∥ PATCH offering academicPeriod → every application stays in a cycle of its offering's period", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      const other = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period });
      await makeCycle({ academicPeriod: period, status: "open_for_applications" });
      const [apply, patch] = await race(() => student.post("/api/student/applications", { offeringId: offering.id }), () => sec.patch(`/api/offerings/${offering.id}`, { academicPeriod: other }));
      no5xx([apply, patch], `round ${i}`);
      const o = await prisma.offering.findUniqueOrThrow({ where: { id: offering.id } });
      const apps = await prisma.application.findMany({ where: { offeringId: offering.id }, include: { cycle: true } });
      const label = `round ${i}: apply ${apply.status} / patch ${patch.status} → offering in ${o.academicPeriod === period ? "original" : "other"} period, ${apps.length} application(s)`;
      for (const a of apps) expect(a.cycle.academicPeriod, label).toBe(o.academicPeriod);
      expect(o.academicPeriod, label).toBe(patch.status === 200 ? other : period);
      expect(apps.length, label).toBe(apply.status === 201 ? 1 : 0);
    }
  });
});

// =================================================================================================
describe("Cycle no longer Draft/Setup × PATCH cycle fields (Q-030)", () => {
  it("open ∥ PATCH cycle fields → fields change only while the cycle is still Draft/Setup", async () => {
    for (let i = 0; i < ROUNDS(); i++) {
      const period = `P${uid()}`;
      await makeOffering({ academicPeriod: period });
      const draft = await makeCycle({ academicPeriod: period });
      openedCycles.push(draft.id);
      const newEnd = new Date(draft.applicationEndAt.getTime() + 7_200_000);
      const [open, patch] = await race(() => sec.patch(`/api/cycles/${draft.id}/status`, { status: "open_for_applications" }), () => sec.patch(`/api/cycles/${draft.id}`, { applicationEndAt: newEnd.toISOString() }));
      no5xx([open, patch], `round ${i}`);
      expect(open.status, `round ${i}: ${open.raw}`).toBe(200);
      const after = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: draft.id } });
      const changed = after.applicationEndAt.getTime() === newEnd.getTime();
      expect(changed, `round ${i}: patch ${patch.status}`).toBe(patch.status === 200);
      // Invariant per Q-030: an edit that landed was made while the cycle was still draft_setup; one that did not land was refused with 409.
      expect(changed ? patch.body.status : "draft_setup", `round ${i}: edit accepted on a non-draft cycle`).toBe("draft_setup");
      expect(changed ? 409 : patch.status, `round ${i}: ${patch.raw}`).toBe(409);
      await prisma.enrollmentCycle.updateMany({ where: { id: draft.id, status: "open_for_applications" }, data: { status: "closed" } });
    }
  });
});

