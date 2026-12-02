import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, makeApplication, makeCycle, makeDiscipline, makeOffering, makeStudent, prisma, secretary, seedDiscipline, startApp, stopApps, uid } from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);

describe("offerings API", () => {
  it("AT-009 POST /api/offerings → 201 and GET /api/offerings/:id returns the same discipline, period, section and capacity", async () => {
    const cs201 = await seedDiscipline("CS201");
    const period = `2026 Fall ${uid()}`;
    const created = await sec.post("/api/offerings", { disciplineId: cs201.id, academicPeriod: period, sectionCode: "B", seatCapacity: 30 });
    expect(created.status).toBe(201);
    const got = await sec.get(`/api/offerings/${created.body.id}`);
    expect(got.status).toBe(200);
    expect(got.body).toMatchObject({ disciplineId: cs201.id, disciplineCode: "CS201", academicPeriod: period, sectionCode: "B", seatCapacity: 30 });
  });

  it("AT-010 seat capacity 0 → 400 “Seat capacity must be a whole number of 1 or more.”, 2.5 → 400 same message, 1 → 201 — also straight to the API", async () => {
    const cs201 = await seedDiscipline("CS201");
    const period = `P${uid()}`;
    const before = await prisma.offering.count({ where: { academicPeriod: period } });
    const send = (seatCapacity: unknown, sectionCode: string) =>
      sec.post("/api/offerings", { disciplineId: cs201.id, academicPeriod: period, sectionCode, seatCapacity });
    for (const bad of [0, 2.5, -3]) {
      const res = await send(bad, "A");
      expect(res.status).toBe(400);
      expect(res.body.fieldErrors).toContainEqual({ field: "seatCapacity", message: "Seat capacity must be a whole number of 1 or more." });
    }
    expect(await prisma.offering.count({ where: { academicPeriod: period } })).toBe(before);
    expect((await send(1, "A")).status).toBe(201);
  });

  it("AT-011 duplicate offering CS201 / period / A → 409 OFFERING_EXISTS “An offering with this discipline, period, and section already exists.”; section B → 201", async () => {
    const cs201 = await seedDiscipline("CS201");
    const period = `P${uid()}`;
    await makeOffering({ disciplineId: cs201.id, academicPeriod: period, sectionCode: "A", seatCapacity: 2 });
    const dup = await sec.post("/api/offerings", { disciplineId: cs201.id, academicPeriod: period, sectionCode: "A", seatCapacity: 5 });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("OFFERING_EXISTS");
    expect(dup.body.message).toBe("An offering with this discipline, period, and section already exists.");
    const other = await sec.post("/api/offerings", { disciplineId: cs201.id, academicPeriod: period, sectionCode: "B", seatCapacity: 5 });
    expect(other.status).toBe(201);
  });

  it("AT-016 PATCH offering seatCapacity 2 → 3 → newest audit entry is seat_capacity_changed by SEC001 for that offering, before 2, after 3, summary containing “2 → 3”", async () => {
    const offering = await makeOffering({ academicPeriod: `P${uid()}`, seatCapacity: 2 });
    const patched = await sec.patch(`/api/offerings/${offering.id}`, { seatCapacity: 3 });
    expect(patched.status).toBe(200);
    expect(patched.body.seatCapacity).toBe(3);
    const log = await sec.get("/api/audit-log");
    expect(log.status).toBe(200);
    const newest = log.body.items.find((i: any) => i.objectId === offering.id);
    expect(newest).toMatchObject({ actionType: "seat_capacity_changed", objectId: offering.id });
    expect(newest.actor.id).toBe("SEC001");
    expect(JSON.stringify(newest.before)).toMatch(/\b2\b/);
    expect(JSON.stringify(newest.after)).toMatch(/\b3\b/);
    expect(newest.summary).toContain("2 → 3");
  });

  it("PATCH an offering to another offering's discipline/period/section → 409 OFFERING_EXISTS; unknown disciplineId → 400; unknown id → 404", async () => {
    const period = `P${uid()}`;
    const d = await makeDiscipline();
    await makeOffering({ disciplineId: d.id, academicPeriod: period, sectionCode: "A" });
    const b = await makeOffering({ disciplineId: d.id, academicPeriod: period, sectionCode: "B" });
    const clash = await sec.patch(`/api/offerings/${b.id}`, { sectionCode: "A" });
    expect(clash.status).toBe(409);
    expect(clash.body.code).toBe("OFFERING_EXISTS");
    const unknown = await sec.patch(`/api/offerings/${b.id}`, { disciplineId: "00000000-0000-4000-8000-000000000000" });
    expect(unknown.status).toBe(400);
    expect(unknown.body.fieldErrors).toContainEqual({ field: "disciplineId", message: "Select a discipline for this offering." });
    const missing = await sec.patch("/api/offerings/00000000-0000-4000-8000-000000000000", { seatCapacity: 3 });
    expect(missing.status).toBe(404);
    expect((await prisma.offering.findUniqueOrThrow({ where: { id: b.id } })).sectionCode).toBe("B");
  });

  it("PATCH discipline/period/section of an offering that already has an application → 409 OFFERING_IN_USE and nothing changes; seat capacity and unchanged identity still save", async () => {
    const period = `P${uid()}`;
    const other = await makeDiscipline();
    const offering = await makeOffering({ academicPeriod: period, sectionCode: "A", seatCapacity: 2 });
    const cycle = await makeCycle({ academicPeriod: period });
    const student = await makeStudent();
    await makeApplication({ studentId: student.id, offeringId: offering.id, cycleId: cycle.id, status: "canceled", canceledAt: new Date() });
    for (const change of [{ academicPeriod: `${period}-2` }, { sectionCode: "Z" }, { disciplineId: other.id }]) {
      const res = await sec.patch(`/api/offerings/${offering.id}`, change);
      expect(res.status, JSON.stringify(change)).toBe(409);
      expect(res.body.code).toBe("OFFERING_IN_USE");
    }
    const after = await prisma.offering.findUniqueOrThrow({ where: { id: offering.id } });
    expect(after).toMatchObject({ disciplineId: offering.disciplineId, academicPeriod: period, sectionCode: "A" });
    const same = await sec.patch(`/api/offerings/${offering.id}`, { disciplineId: offering.disciplineId, academicPeriod: period, sectionCode: "A", seatCapacity: 7 });
    expect(same.status).toBe(200);
    expect(same.body.seatCapacity).toBe(7);
  });
});
