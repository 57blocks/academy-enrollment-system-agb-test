import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, makeOffering, prisma, secretary, seedDiscipline, startApp, stopApps, uid } from "../../test/helpers";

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
    const newest = log.body.items[0];
    expect(newest).toMatchObject({ actionType: "seat_capacity_changed", objectId: offering.id });
    expect(newest.actor.id).toBe("SEC001");
    expect(JSON.stringify(newest.before)).toMatch(/\b2\b/);
    expect(JSON.stringify(newest.after)).toMatch(/\b3\b/);
    expect(newest.summary).toContain("2 → 3");
  });
});
