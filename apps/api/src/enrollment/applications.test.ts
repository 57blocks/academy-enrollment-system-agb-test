import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, PRD_COPY, ana, bruno, clara, closeCreatedOpenCycles, makeApplication, makeCycle, makeOffering,
  makePublishedEnrollment, makeRun, makeResult, prisma, seedCycle, seedOffering, startApp, stopApps, uid,
} from "../../test/helpers";

let app: FastifyInstance;
let b: Client; // Bruno, S002
beforeAll(async () => {
  app = await startApp();
  b = await bruno(app);
});
afterAll(async () => {
  await closeCreatedOpenCycles();
  await stopApps();
});

/** One offering in its own period with an Open cycle 1. */
async function openOffering(seatCapacity = 2) {
  const period = `P${uid()}`;
  const offering = await makeOffering({ academicPeriod: period, seatCapacity });
  const cycle = await makeCycle({ academicPeriod: period, status: "open_for_applications" });
  return { period, offering, cycle };
}
const apply = (c: Client, offeringId: string) => c.post("/api/student/applications", { offeringId });
const day = 86_400_000;

describe("applications API", () => {
  it("AT-022 Bruno POST /api/student/applications in an Open cycle → 201 submitted, submittedAt set by the server within 2 s, audit application_submitted", async () => {
    const { offering, cycle } = await openOffering();
    const sentAt = Date.now();
    const res = await apply(b, offering.id);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ offeringId: offering.id, cycleId: cycle.id, status: "submitted", reason: null });
    expect(Math.abs(new Date(res.body.submittedAt).getTime() - sentAt)).toBeLessThan(2000);
    const audit = await prisma.auditLogEntry.findMany({ where: { objectId: res.body.id, actionType: "application_submitted" } });
    expect(audit).toHaveLength(1);
    expect(audit[0].actorUserId).toBe("S002");
  });

  it("AT-023 a second POST for the same offering → 409 DUPLICATE_APPLICATION with the PRD copy; exactly one submitted application exists", async () => {
    const { offering } = await openOffering();
    expect((await apply(b, offering.id)).status).toBe(201);
    const second = await apply(b, offering.id);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe("DUPLICATE_APPLICATION");
    expect(second.body.message).toBe(PRD_COPY.duplicate);
    expect(await prisma.application.count({ where: { offeringId: offering.id, studentId: "S002", status: "submitted" } })).toBe(1);
  });

  it("AT-024 10 parallel POSTs by one student for one offering → exactly one 201, the rest 409 DUPLICATE_APPLICATION; one submitted row", async () => {
    const { offering } = await openOffering();
    const results = await Promise.all(Array.from({ length: 10 }, () => apply(b, offering.id)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const rest = results.filter((r) => r.status !== 201);
    expect(rest).toHaveLength(9);
    for (const r of rest) {
      expect(r.status).toBe(409);
      expect(r.body.code).toBe("DUPLICATE_APPLICATION");
    }
    expect(await prisma.application.count({ where: { offeringId: offering.id, status: "submitted" } })).toBe(1);
  });

  it("AT-025 apply to a Closed cycle → 409 “Applications are not open for this cycle.”; a Draft cycle whose dates include today → 409 same; an Open cycle whose applicationEndAt is yesterday → 201", async () => {
    const closedPeriod = `P${uid()}`;
    const closedOffering = await makeOffering({ academicPeriod: closedPeriod });
    await makeCycle({ academicPeriod: closedPeriod, status: "closed" });
    const closed = await apply(b, closedOffering.id);
    expect(closed.status).toBe(409);
    expect(closed.body.message).toBe(PRD_COPY.notOpen);

    const draftPeriod = `P${uid()}`;
    const draftOffering = await makeOffering({ academicPeriod: draftPeriod });
    await makeCycle({ academicPeriod: draftPeriod, status: "draft_setup", startAt: new Date(Date.now() - day), endAt: new Date(Date.now() + day) });
    const draft = await apply(b, draftOffering.id);
    expect(draft.status).toBe(409);
    expect(draft.body.message).toBe(PRD_COPY.notOpen);

    const latePeriod = `P${uid()}`;
    const lateOffering = await makeOffering({ academicPeriod: latePeriod });
    await makeCycle({ academicPeriod: latePeriod, status: "open_for_applications", endAt: new Date(Date.now() - day), startAt: new Date(Date.now() - 10 * day) });
    expect((await apply(b, lateOffering.id)).status).toBe(201); // dates are informational (Q-003)
  });

  it("AT-027 Ana (enrolled in the offering by a published cycle 1) applies in cycle 2 → 409 ALREADY_ENROLLED “You are already enrolled in this offering.”", async () => {
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period, seatCapacity: 1 });
    const first = await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "results_published" });
    await makePublishedEnrollment({ cycleId: first.id, offeringId: offering.id, studentId: "S001" });
    await makeCycle({ academicPeriod: period, cycleNumber: 2, status: "open_for_applications" });
    const a = await ana(app);
    const res = await apply(a, offering.id);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("ALREADY_ENROLLED");
    expect(res.body.message).toBe(PRD_COPY.alreadyEnrolled);
    expect(await prisma.application.count({ where: { offeringId: offering.id, studentId: "S001", status: "submitted" } })).toBe(0);
  });

  it("AT-030 cancel then re-apply to the same offering → a new application id with a later submittedAt; the old application stays canceled", async () => {
    const { offering } = await openOffering();
    const first = await apply(b, offering.id);
    expect(first.status).toBe(201);
    const cancel = await b.post(`/api/student/applications/${first.body.id}/cancellation`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe("canceled");
    const second = await apply(b, offering.id);
    expect(second.status).toBe(201);
    expect(second.body.id).not.toBe(first.body.id);
    expect(new Date(second.body.submittedAt).getTime()).toBeGreaterThan(new Date(first.body.submittedAt).getTime());
    expect((await prisma.application.findUniqueOrThrow({ where: { id: first.body.id } })).status).toBe("canceled");
  });

  it("AT-031 cancel an application whose cycle is Closed → 409 “Applications are not open for this cycle.”; status unchanged", async () => {
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period });
    const cycle = await makeCycle({ academicPeriod: period, status: "closed" });
    const application = await makeApplication({ studentId: "S002", offeringId: offering.id, cycleId: cycle.id });
    const res = await b.post(`/api/student/applications/${application.id}/cancellation`);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(PRD_COPY.notOpen);
    const after = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(after.status).toBe("submitted");
    expect(after.canceledAt).toBeNull();
    expect(await prisma.auditLogEntry.count({ where: { objectId: application.id } })).toBe(0);
  });

  it("AT-032 cancel an already canceled application → 200 with the same record, canceledAt unchanged, audit entry count unchanged", async () => {
    const { offering } = await openOffering();
    const created = await apply(b, offering.id);
    const first = await b.post(`/api/student/applications/${created.body.id}/cancellation`);
    expect(first.status).toBe(200);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: created.body.id } });
    const auditBefore = await prisma.auditLogEntry.count({ where: { objectId: created.body.id } });
    const again = await b.post(`/api/student/applications/${created.body.id}/cancellation`);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    const after = await prisma.application.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(after.canceledAt?.getTime()).toBe(stored.canceledAt?.getTime());
    expect(stored.canceledAt).not.toBeNull();
    expect(await prisma.auditLogEntry.count({ where: { objectId: created.body.id } })).toBe(auditBefore);
  });

  it("AT-049 Bruno GET Ana's application → 404 with none of Ana's data in the body; POST its cancellation → 404 and nothing changes", async () => {
    const { offering, cycle } = await openOffering();
    const anas = await makeApplication({ studentId: "S001", offeringId: offering.id, cycleId: cycle.id });
    const read = await b.get(`/api/student/applications/${anas.id}`);
    expect(read.status).toBe(404);
    for (const needle of ["S001", "ana@example.edu", anas.id, offering.id]) expect(read.raw).not.toContain(needle);
    const cancel = await b.post(`/api/student/applications/${anas.id}/cancellation`);
    expect(cancel.status).toBe(404);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: anas.id } });
    expect(stored.status).toBe("submitted");
    expect(await prisma.auditLogEntry.count({ where: { objectId: anas.id } })).toBe(0);
    const unknown = await b.get(`/api/student/applications/00000000-0000-4000-8000-000000000000`);
    expect(unknown.status).toBe(404);
  });

  it("AT-054 GET /api/student/applications/:id → Clara's rejected application has reason prerequisite_not_completed; Bruno's has no_seats_rank_too_low", async () => {
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period, seatCapacity: 1 });
    const cycle = await makeCycle({ academicPeriod: period, status: "results_published" });
    const run = await makeRun({ cycleId: cycle.id, status: "published" });
    const brunoApp = await makeApplication({ studentId: "S002", offeringId: offering.id, cycleId: cycle.id, status: "rejected", reason: "no_seats_rank_too_low" });
    const claraApp = await makeApplication({ studentId: "S003", offeringId: offering.id, cycleId: cycle.id, status: "rejected", reason: "prerequisite_not_completed" });
    await makeResult({ decisionRunId: run.id, applicationId: brunoApp.id, studentId: "S002", offeringId: offering.id, decision: "rejected", reason: "no_seats_rank_too_low", rankPosition: 2, published: true });
    await makeResult({ decisionRunId: run.id, applicationId: claraApp.id, studentId: "S003", offeringId: offering.id, decision: "rejected", reason: "prerequisite_not_completed", rankPosition: null, published: true });

    const c: Client = await clara(app);
    const claraRes = await c.get(`/api/student/applications/${claraApp.id}`);
    expect(claraRes.status).toBe(200);
    expect(claraRes.body).toMatchObject({ status: "rejected", reason: "prerequisite_not_completed" });
    const brunoRes = await b.get(`/api/student/applications/${brunoApp.id}`);
    expect(brunoRes.body).toMatchObject({ status: "rejected", reason: "no_seats_rank_too_low" });
  });

  it("AT-055 Bruno, rejected in cycle 1, has no application in cycle 2 until he applies; his POST for the same offering in cycle 2 → 201", async () => {
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period, seatCapacity: 1 });
    const first = await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "results_published" });
    await makeApplication({ studentId: "S002", offeringId: offering.id, cycleId: first.id, status: "rejected", reason: "no_seats_rank_too_low" });
    const second = await makeCycle({ academicPeriod: period, cycleNumber: 2, status: "open_for_applications" });
    expect(await prisma.application.count({ where: { cycleId: second.id, studentId: "S002" } })).toBe(0);
    const res = await apply(b, offering.id);
    expect(res.status).toBe(201);
    expect(res.body.cycleId).toBe(second.id);
    expect(res.body.status).toBe("submitted");
  });

  it("AT-076 responses of GET /api/student/offerings, /api/student/offerings/:id and /api/student/applications contain no seat counts and no rank fields", async () => {
    const spring2 = await seedCycle("2026 Spring", 2);
    const cs201 = await seedOffering("CS201", "A", "2026 Spring");
    const keys = (value: unknown, out: string[] = []): string[] => {
      if (Array.isArray(value)) value.forEach((v) => keys(v, out));
      else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) (out.push(k), keys(v, out));
      return out;
    };
    const forbidden = /seat|rank|remaining|available(?!Offerings)/i;
    const list = await b.get("/api/student/offerings");
    expect(list.status).toBe(200);
    expect(list.body.cycle?.id).toBe(spring2.id);
    const detail = await b.get(`/api/student/offerings/${cs201.id}`);
    expect(detail.status).toBe(200);
    const mine = await b.get("/api/student/applications");
    expect(mine.status).toBe(200);
    for (const res of [list, detail, mine]) expect(keys(res.body).filter((k) => forbidden.test(k))).toEqual([]);
  });

  it("browse: a canceled application is not shown as applied, and offerings of every open cycle are listed", async () => {
    const one = await openOffering();
    const two = await openOffering();
    const first = await apply(b, one.offering.id);
    expect((await b.post(`/api/student/applications/${first.body.id}/cancellation`)).status).toBe(200);
    const list = await b.get("/api/student/offerings");
    const byId = (id: string) => list.body.items.find((o: any) => o.id === id);
    expect(byId(one.offering.id)).toBeDefined();
    expect(byId(one.offering.id).myApplication).toBeNull();
    expect(byId(two.offering.id)).toBeDefined(); // a second open cycle in another period is not hidden
  });

  it("two concurrent cancellations of one application write a single audit entry", async () => {
    const { offering } = await openOffering();
    const created = await apply(b, offering.id);
    const url = `/api/student/applications/${created.body.id}/cancellation`;
    const [r1, r2] = await Promise.all([b.post(url), b.post(url)]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(await prisma.auditLogEntry.count({ where: { objectId: created.body.id, actionType: "application_canceled" } })).toBe(1);
  });
});
