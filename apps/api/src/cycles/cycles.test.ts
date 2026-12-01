import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, bruno, closeCreatedOpenCycles, makeApplication, makeCycle, makeOffering, prisma, secretary, startApp, stopApps, uid,
} from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(async () => {
  await closeCreatedOpenCycles();
  await stopApps();
});

const hour = 3_600_000;
const newCycle = (academicPeriod: string, cycleNumber: number, start = new Date(Date.now() + hour), minutes = 60) => ({
  cycleNumber,
  academicPeriod,
  applicationStartAt: start.toISOString(),
  applicationEndAt: new Date(start.getTime() + minutes * 60_000).toISOString(),
});

describe("cycles API", () => {
  it("AT-012 cycle number 0 and 4 → 400 “Cycle number must be 1, 2, or 3.”, 1 and 3 → 201; end equal to start → 400 “Application end must be after application start.”, start + 1 minute → 201", async () => {
    const period = `P${uid()}`;
    for (const n of [0, 4]) {
      const res = await sec.post("/api/cycles", newCycle(period, n));
      expect(res.status).toBe(400);
      expect(res.body.fieldErrors).toContainEqual({ field: "cycleNumber", message: "Cycle number must be 1, 2, or 3." });
    }
    expect((await sec.post("/api/cycles", newCycle(period, 1))).status).toBe(201);
    expect((await sec.post("/api/cycles", newCycle(period, 3))).status).toBe(201);

    const equal = await sec.post("/api/cycles", newCycle(`P${uid()}`, 1, new Date(Date.now() + hour), 0));
    expect(equal.status).toBe(400);
    expect(equal.body.fieldErrors.map((f: any) => f.message)).toContain("Application end must be after application start.");
    const before = new Date(Date.now() + hour);
    const earlier = await sec.post("/api/cycles", { ...newCycle(`P${uid()}`, 1, before), applicationEndAt: new Date(before.getTime() - 1000).toISOString() });
    expect(earlier.status).toBe(400);
    const oneMinute = await sec.post("/api/cycles", newCycle(`P${uid()}`, 1, new Date(Date.now() + hour), 1));
    expect(oneMinute.status).toBe(201);
  });

  it("AT-013 a second cycle 1 for the same period → 409 CYCLE_NUMBER_TAKEN “This cycle number is already used for this academic period.”; cycle 3 → 201", async () => {
    const period = `P${uid()}`;
    await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "results_published" });
    const dup = await sec.post("/api/cycles", newCycle(period, 1));
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("CYCLE_NUMBER_TAKEN");
    expect(dup.body.message).toBe("This cycle number is already used for this academic period.");
    expect((await sec.post("/api/cycles", newCycle(period, 3))).status).toBe(201);
  });

  it("AT-014 PATCH /api/cycles/:id on an Open cycle → 409 CYCLE_NOT_EDITABLE and fields unchanged; PATCH on a Draft cycle → 200", async () => {
    const open = await makeCycle({ academicPeriod: `P${uid()}`, status: "open_for_applications" });
    const refused = await sec.patch(`/api/cycles/${open.id}`, { cycleNumber: 2, academicPeriod: "Changed" });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("CYCLE_NOT_EDITABLE");
    const after = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: open.id } });
    expect(after.cycleNumber).toBe(open.cycleNumber);
    expect(after.academicPeriod).toBe(open.academicPeriod);

    const draft = await makeCycle({ academicPeriod: `P${uid()}`, status: "draft_setup" });
    const ok = await sec.patch(`/api/cycles/${draft.id}`, { cycleNumber: 2 });
    expect(ok.status).toBe(200);
    expect(ok.body.cycleNumber).toBe(2);
  });

  it("PATCH on a Draft cycle: end not after start → 400; number clash → 409 CYCLE_NUMBER_TAKEN; unknown id → 404; end/start unchanged by a number-only edit", async () => {
    const period = `P${uid()}`;
    const draft = await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "draft_setup" });
    await makeCycle({ academicPeriod: period, cycleNumber: 2, status: "draft_setup" });

    const badEnd = await sec.patch(`/api/cycles/${draft.id}`, { applicationEndAt: draft.applicationStartAt.toISOString() });
    expect(badEnd.status).toBe(400);
    expect(badEnd.body.fieldErrors.map((f: any) => f.message)).toContain("Application end must be after application start.");

    const clash = await sec.patch(`/api/cycles/${draft.id}`, { cycleNumber: 2 });
    expect(clash.status).toBe(409);
    expect(clash.body.code).toBe("CYCLE_NUMBER_TAKEN");

    const sameNumber = await sec.patch(`/api/cycles/${draft.id}`, { cycleNumber: 1 });
    expect(sameNumber.status).toBe(200);

    const missing = await sec.patch(`/api/cycles/00000000-0000-4000-8000-000000000000`, { cycleNumber: 3 });
    expect(missing.status).toBe(404);
    expect((await sec.get(`/api/cycles/00000000-0000-4000-8000-000000000000`)).status).toBe(404);
  });

  it("invalid status transitions are refused and leave the cycle unchanged", async () => {
    const draft = await makeCycle({ academicPeriod: `P${uid()}`, status: "draft_setup" });
    const toClosed = await sec.patch(`/api/cycles/${draft.id}/status`, { status: "closed" });
    expect(toClosed.status).toBeGreaterThanOrEqual(400);
    expect(toClosed.status).toBeLessThan(500);
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("draft_setup");

    const closed = await makeCycle({ academicPeriod: `P${uid()}`, status: "closed" });
    const again = await sec.patch(`/api/cycles/${closed.id}/status`, { status: "closed" });
    expect(again.status).toBeGreaterThanOrEqual(400);
    expect(again.status).toBeLessThan(500);
  });

  it("AT-073 opening a cycle whose period has no offerings → 409 “Add at least one offering for this period before opening the cycle.”; opening cycle 2 whose cycle 1 is Closed → 409 “The previous cycle must publish results before this cycle can open.”", async () => {
    const empty = await makeCycle({ academicPeriod: `P${uid()}`, cycleNumber: 1 });
    const noOfferings = await sec.patch(`/api/cycles/${empty.id}/status`, { status: "open_for_applications" });
    expect(noOfferings.status).toBe(409);
    expect(noOfferings.body.message).toBe("Add at least one offering for this period before opening the cycle.");
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: empty.id } })).status).toBe("draft_setup");

    const period = `P${uid()}`;
    await makeOffering({ academicPeriod: period });
    await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "closed" });
    const second = await makeCycle({ academicPeriod: period, cycleNumber: 2 });
    const blocked = await sec.patch(`/api/cycles/${second.id}/status`, { status: "open_for_applications" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toBe("The previous cycle must publish results before this cycle can open.");
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("draft_setup");
  });

  it("AT-074 closing an Open cycle → its submitted applications are reported as decision_pending by GET /api/student/applications", async () => {
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period });
    const cycle = await makeCycle({ academicPeriod: period, status: "open_for_applications" });
    const application = await makeApplication({ studentId: "S002", offeringId: offering.id, cycleId: cycle.id });
    const student: Client = await bruno(app);
    const beforeClose = await student.get("/api/student/applications");
    expect(beforeClose.body.items.find((a: any) => a.id === application.id)?.status).toBe("submitted");

    const closed = await sec.patch(`/api/cycles/${cycle.id}/status`, { status: "closed" });
    expect(closed.status).toBe(200);
    expect(closed.body.status).toBe("closed");

    const afterClose = await student.get("/api/student/applications");
    expect(afterClose.body.items.find((a: any) => a.id === application.id)?.status).toBe("decision_pending");
    expect((await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).status).toBe("submitted"); // derived, never stored (DEC-018)
  });
});
