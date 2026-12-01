import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, bruno, makeCycle, makeOffering, makePublishedEnrollment, makeStudent, prisma, secretary, seedCycle, seedOffering, startApp, stopApps, uid,
} from "../../test/helpers";
import { availableSeats } from "./seats";

let app: FastifyInstance;
beforeAll(async () => {
  app = await startApp();
});
afterAll(stopApps);

describe("availableSeats (INV-004)", () => {
  it("AT-075 capacity 1 / 1 enrolled earlier → offering not in GET /api/student/offerings; capacity 2 / 1 enrolled → listed; capacity lowered to 1 with 2 enrolled → save 200, availableSeats 0, published results unchanged", async () => {
    // Seed: 2026 Spring cycle 2 is the Open cycle; CS301-A (cap 1) is full from cycle 1, CS201-A (cap 2) has 1 enrolled.
    const student: Client = await bruno(app);
    const cycle2 = await seedCycle("2026 Spring", 2);
    const cs301 = await seedOffering("CS301", "A", "2026 Spring");
    const cs201 = await seedOffering("CS201", "A", "2026 Spring");
    const list = await student.get("/api/student/offerings");
    expect(list.status).toBe(200);
    const ids = list.body.items.map((i: any) => i.id);
    expect(ids).not.toContain(cs301.id);
    expect(ids).toContain(cs201.id);
    expect(await availableSeats(prisma, { offeringId: cs301.id, cycleId: cycle2.id })).toBe(0);
    expect(await availableSeats(prisma, { offeringId: cs201.id, cycleId: cycle2.id })).toBe(1);

    // Own data: capacity 2 with 2 enrolled in published cycle 1 → lower the capacity to 1.
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period, seatCapacity: 2 });
    const first = await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "results_published" });
    const later = await makeCycle({ academicPeriod: period, cycleNumber: 2, status: "closed" });
    const s1 = await makeStudent();
    const s2 = await makeStudent();
    await makePublishedEnrollment({ cycleId: first.id, offeringId: offering.id, studentId: s1.id });
    await makePublishedEnrollment({ cycleId: first.id, offeringId: offering.id, studentId: s2.id });
    expect(await availableSeats(prisma, { offeringId: offering.id, cycleId: later.id })).toBe(0);
    const resultsBefore = await prisma.enrollmentResult.findMany({ where: { offeringId: offering.id }, orderBy: { id: "asc" } });

    const sec = await secretary(app);
    const lowered = await sec.patch(`/api/offerings/${offering.id}`, { seatCapacity: 1 });
    expect(lowered.status).toBe(200);
    expect(await availableSeats(prisma, { offeringId: offering.id, cycleId: later.id })).toBe(0); // floored at 0, never negative
    const resultsAfter = await prisma.enrollmentResult.findMany({ where: { offeringId: offering.id }, orderBy: { id: "asc" } });
    expect(resultsAfter).toEqual(resultsBefore);
    expect(await prisma.application.count({ where: { offeringId: offering.id, status: "enrolled" } })).toBe(2);

    // partial: capacity 3 with 2 enrolled → 1
    await sec.patch(`/api/offerings/${offering.id}`, { seatCapacity: 3 });
    expect(await availableSeats(prisma, { offeringId: offering.id, cycleId: later.id })).toBe(1);
    // the cycle's own (not-yet-published) applications never reduce the count
    expect(await availableSeats(prisma, { offeringId: offering.id, cycleId: first.id })).toBe(3);
  });
});
