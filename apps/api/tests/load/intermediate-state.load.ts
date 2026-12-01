/**
 * Concurrency — intermediate state: while a decision run is `processing` (cycle in Decision Processing), every action
 * that conflicts with it is refused and leaves no trace (Q-019 edit lock with “Editing is locked while decision
 * processing is in progress.”, US006 duplicate run, publish during processing, apply/cancel outside an open cycle).
 * All conflicting requests are fired at once, in parallel, while the run is held in `processing`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, bruno, makeApplication, makeClosedScenario, makeCycle, makeDiscipline, makeOffering, prisma, secretary, startApp, stopApps, uid,
  waitForNoProcessingRun, waitForRun,
} from "../../test/helpers";
import { jittered, no5xx } from "./load-helpers";

const EDIT_LOCKED = "Editing is locked while decision processing is in progress.";
const ALREADY = "Decision processing is already in progress.";
const NOT_OPEN = "Applications are not open for this cycle.";

let app: FastifyInstance;
let sec: Client;
let student: Client;
const toClose: string[] = [];

beforeAll(async () => {
  await waitForNoProcessingRun();
  app = await startApp({ decisionJobDelayMs: 3_000 }); // the run stays `processing` for 3 s
  sec = await secretary(app);
  student = await bruno(app);
});
afterAll(async () => {
  await waitForNoProcessingRun();
  if (toClose.length) await prisma.enrollmentCycle.updateMany({ where: { id: { in: toClose }, status: "open_for_applications" }, data: { status: "closed" } });
  await stopApps();
});

describe("while a decision run is processing", () => {
  it("every conflicting write is refused and changes nothing; once the run ends, edits work again", async () => {
    const s = await makeClosedScenario({ seats: 1 });
    const other = await makeClosedScenario({ seats: 1 });
    const otherDiscipline = await makeDiscipline();
    const draftPeriod = `P${uid()}`;
    await makeOffering({ academicPeriod: draftPeriod });
    const draft = await makeCycle({ academicPeriod: draftPeriod });
    const openPeriod = `P${uid()}`;
    await makeOffering({ academicPeriod: openPeriod });
    const openCycle = await makeCycle({ academicPeriod: openPeriod, status: "open_for_applications" });
    toClose.push(openCycle.id);
    // bruno's own submitted application in the cycle being decided (seeded directly: the cycle is closed)
    const brunoApp = await makeApplication({ studentId: "S002", offeringId: s.offering.id, cycleId: s.cycle.id, status: "submitted" });
    expect((await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: "S002" } })).reviewStatus).toBe("complete"); // seed: S002 complete
    const auditBefore = await prisma.auditLogEntry.count();

    const run = await sec.post(`/api/cycles/${s.cycle.id}/decision-runs`);
    expect(run.status, run.raw).toBe(202);
    expect((await prisma.decisionRun.findUniqueOrThrow({ where: { id: run.body.id } })).status).toBe("processing");
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: s.cycle.id } })).status).toBe("decision_processing");
    expect(await prisma.editLock.count()).toBe(1);

    const code = `IM${uid()}`.toUpperCase();
    const newEnd = new Date(draft.applicationEndAt.getTime() + 3_600_000);
    const attempts = {
      createDiscipline: () => sec.post("/api/disciplines", { code, name: "During processing", creditValue: 3, prerequisiteIds: [] }),
      editDiscipline: () => sec.patch(`/api/disciplines/${s.discipline.id}`, { prerequisiteIds: [otherDiscipline.id] }),
      createOffering: () => sec.post("/api/offerings", { disciplineId: otherDiscipline.id, academicPeriod: s.period, sectionCode: "Q", seatCapacity: 3 }),
      editOffering: () => sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 5 }),
      createCycle: () => sec.post("/api/cycles", { cycleNumber: 2, academicPeriod: s.period, applicationStartAt: new Date().toISOString(), applicationEndAt: newEnd.toISOString() }),
      editCycle: () => sec.patch(`/api/cycles/${draft.id}`, { applicationEndAt: newEnd.toISOString() }),
      openCycle: () => sec.patch(`/api/cycles/${draft.id}/status`, { status: "open_for_applications" }),
      closeCycle: () => sec.patch(`/api/cycles/${openCycle.id}/status`, { status: "closed" }),
      editProfile: () => sec.put(`/api/students/${s.students[1].id}/academic-profile`, { completedCredits: 300, gradeAverage: 9, completedDisciplineIds: [] }),
      runAgain: () => sec.post(`/api/cycles/${s.cycle.id}/decision-runs`),
      runOther: () => sec.post(`/api/cycles/${other.cycle.id}/decision-runs`),
      publish: () => sec.post(`/api/cycles/${s.cycle.id}/publication`),
      apply: () => student.post("/api/student/applications", { offeringId: s.offering.id }),
      cancel: () => student.post(`/api/student/applications/${brunoApp.id}/cancellation`),
    };
    const names = Object.keys(attempts) as (keyof typeof attempts)[];
    const responses = await Promise.all(names.map((n) => jittered(attempts[n], 30)));
    const r = Object.fromEntries(names.map((n, i) => [n, responses[i]])) as Record<keyof typeof attempts, (typeof responses)[number]>;
    no5xx(responses, "during processing");
    // the run must still have been processing when the last answer arrived, or the test proves nothing
    expect((await prisma.decisionRun.findUniqueOrThrow({ where: { id: run.body.id } })).status, "run finished too early — raise decisionJobDelayMs").toBe("processing");

    for (const n of ["createDiscipline", "editDiscipline", "createOffering", "editOffering", "createCycle", "editCycle", "openCycle", "closeCycle", "editProfile"] as const) {
      expect(r[n].status, `${n}: ${r[n].raw}`).toBe(423);
      expect(r[n].body.message, n).toBe(EDIT_LOCKED);
    }
    for (const n of ["runAgain", "runOther", "publish"] as const) {
      expect(r[n].status, `${n}: ${r[n].raw}`).toBe(409);
      expect(r[n].body.message, n).toBe(ALREADY);
    }
    expect(r.apply.status, r.apply.raw).toBe(409);
    expect(r.apply.body.message).toBe(NOT_OPEN);
    expect(r.cancel.status, r.cancel.raw).toBe(409);
    expect(r.cancel.body.message).toBe(NOT_OPEN);

    // nothing changed
    expect(await prisma.discipline.count({ where: { codeKey: code.toLowerCase() } })).toBe(0);
    expect(await prisma.disciplinePrerequisite.count({ where: { disciplineId: s.discipline.id } })).toBe(0);
    expect(await prisma.offering.count({ where: { academicPeriod: s.period } })).toBe(1);
    expect((await prisma.offering.findUniqueOrThrow({ where: { id: s.offering.id } })).seatCapacity).toBe(1);
    expect(await prisma.enrollmentCycle.count({ where: { academicPeriod: s.period } })).toBe(1);
    const draftAfter = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: draft.id } });
    expect(draftAfter.status).toBe("draft_setup");
    expect(draftAfter.applicationEndAt.getTime()).toBe(draft.applicationEndAt.getTime());
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: openCycle.id } })).status).toBe("open_for_applications");
    expect((await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: s.students[1].id } })).completedCredits).toBe(90);
    expect(await prisma.decisionRun.count({ where: { cycleId: { in: [s.cycle.id, other.cycle.id] } } })).toBe(1);
    expect(await prisma.decisionRun.count({ where: { status: "processing" } })).toBe(1);
    expect(await prisma.application.count({ where: { cycleId: s.cycle.id } })).toBe(3);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: brunoApp.id } })).status).toBe("submitted");
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: s.cycle.id } })).status).toBe("decision_processing");
    expect(await prisma.auditLogEntry.count(), "only the run-start audit entry was added").toBe(auditBefore + 1);

    // reads keep working during processing
    const results = await sec.get(`/api/cycles/${s.cycle.id}/results`);
    expect(results.status).toBe(200);
    expect(results.body.cycleStatus).toBe("decision_processing");
    expect(results.body.latestRun.status).toBe("processing");

    // after the run: lock released, edits accepted again
    const done = await waitForRun(sec, run.body.id);
    expect(done.status).toBe("completed_unpublished");
    expect(await prisma.editLock.count()).toBe(0);
    const afterEdit = await sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 5 });
    expect(afterEdit.status, afterEdit.raw).toBe(200);
  });
});
