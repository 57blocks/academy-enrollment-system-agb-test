import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, makeDiscipline, messages, prisma, ana, secretary, seedDiscipline, startApp, stopApps, uid, Res } from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);

const body = (over: Record<string, unknown> = {}) => ({
  code: `CS4${uid()}`.toUpperCase(),
  name: "Distributed Systems",
  creditValue: 4,
  prerequisiteIds: [] as string[],
  ...over,
});
const countAll = () => prisma.discipline.count();

describe("disciplines API", () => {
  it("AT-001 Secretary POST /api/disciplines with a prerequisite → 201, and GET returns that prerequisite", async () => {
    const cs301 = await seedDiscipline("CS301");
    const payload = body({ prerequisiteIds: [cs301.id] });
    const created: Res = await sec.post("/api/disciplines", payload);
    expect(created.status).toBe(201);
    expect(created.body.code).toBe(payload.code);
    const got = await sec.get(`/api/disciplines/${created.body.id}`);
    expect(got.status).toBe(200);
    expect(got.body.prerequisites.map((p: any) => p.id)).toEqual([cs301.id]);
    expect(got.body.prerequisites[0].code).toBe("CS301");
    expect(got.body.creditValue).toBe(4);
  });

  it("AT-002 blank code → 400 “Enter a discipline code.”; creditValue 0 → 400 “Credit value must be a whole number of 1 or more.”; creditValue 1 → 201; nothing stored on 400", async () => {
    const before = await countAll();
    const blank = await sec.post("/api/disciplines", body({ code: "" }));
    expect(blank.status).toBe(400);
    expect(blank.body.fieldErrors).toContainEqual({ field: "code", message: "Enter a discipline code." });
    for (const creditValue of [0, -1, 2.5]) {
      const bad = await sec.post("/api/disciplines", body({ creditValue }));
      expect(bad.status).toBe(400);
      expect(bad.body.fieldErrors).toContainEqual({ field: "creditValue", message: "Credit value must be a whole number of 1 or more." });
    }
    expect(await countAll()).toBe(before); // nothing stored on any 400
    const boundary = await sec.post("/api/disciplines", body({ creditValue: 1 }));
    expect(boundary.status).toBe(201);
    expect(await countAll()).toBe(before + 1);
  });

  it("AT-003 POST /api/disciplines as a Student → 403 FORBIDDEN, with no session → 401; no row created", async () => {
    const student = await ana(app);
    const payload = body();
    const asStudent = await student.post("/api/disciplines", payload);
    expect(asStudent.status).toBe(403);
    expect(asStudent.body.code).toBe("FORBIDDEN");
    const anonymous = await new Client(app).post("/api/disciplines", payload);
    expect(anonymous.status).toBe(401);
    expect(await prisma.discipline.count({ where: { codeKey: payload.code.toLowerCase() } })).toBe(0);
  });

  it("AT-005 saving code cs201 while CS201 exists → 409 DISCIPLINE_CODE_TAKEN “A discipline with this code already exists.”; a new code → 201", async () => {
    const dup = await sec.post("/api/disciplines", body({ code: "cs201" }));
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("DISCIPLINE_CODE_TAKEN");
    expect(dup.body.message).toBe("A discipline with this code already exists.");
    const upper = await sec.post("/api/disciplines", body({ code: "CS201" }));
    expect(upper.status).toBe(409);
    const fresh = await sec.post("/api/disciplines", body());
    expect(fresh.status).toBe(201);
  });

  it("AT-006 PATCH a discipline adding itself to prerequisiteIds → 400 “A discipline cannot be its own prerequisite.”; prerequisites unchanged", async () => {
    const other = await makeDiscipline();
    const d = await makeDiscipline({ prerequisiteIds: [other.id] });
    const res = await sec.patch(`/api/disciplines/${d.id}`, { prerequisiteIds: [other.id, d.id] });
    expect(res.status).toBe(400);
    expect(messages(res.body)).toContain("A discipline cannot be its own prerequisite.");
    const rows = await prisma.disciplinePrerequisite.findMany({ where: { disciplineId: d.id } });
    expect(rows.map((r) => r.prerequisiteId)).toEqual([other.id]);
  });

  it("PATCH a discipline's code to another discipline's code (any case) → 409 DISCIPLINE_CODE_TAKEN; code unchanged", async () => {
    const a = await makeDiscipline();
    const b = await makeDiscipline();
    const res = await sec.patch(`/api/disciplines/${b.id}`, { code: a.code.toLowerCase() });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("DISCIPLINE_CODE_TAKEN");
    expect((await prisma.discipline.findUniqueOrThrow({ where: { id: b.id } })).code).toBe(b.code);
  });

  it("POST with duplicate prerequisite ids stores each once and audits the same deduplicated, sorted list", async () => {
    const p1 = await makeDiscipline();
    const p2 = await makeDiscipline();
    const [lo, hi] = [p1.id, p2.id].sort();
    const created = await sec.post("/api/disciplines", body({ prerequisiteIds: [hi, lo, hi] }));
    expect(created.status).toBe(201);
    expect(await prisma.disciplinePrerequisite.count({ where: { disciplineId: created.body.id } })).toBe(2);
    const entry = await prisma.auditLogEntry.findFirstOrThrow({ where: { objectId: created.body.id, actionType: "prerequisites_changed" } });
    expect(entry.afterValue).toEqual([lo, hi]);
  });

  it("concurrent PATCHes of one discipline's prerequisites serialise: audit entries chain (second before = first after)", async () => {
    const a = await makeDiscipline();
    const b = await makeDiscipline();
    const d = await makeDiscipline();
    await Promise.all([
      sec.patch(`/api/disciplines/${d.id}`, { prerequisiteIds: [a.id] }),
      sec.patch(`/api/disciplines/${d.id}`, { prerequisiteIds: [b.id] }),
    ]);
    const entries = await prisma.auditLogEntry.findMany({ where: { objectId: d.id, actionType: "prerequisites_changed" }, orderBy: { timestamp: "asc" } });
    expect(entries).toHaveLength(2);
    expect(entries[0].beforeValue).toEqual([]);
    expect(entries[1].beforeValue).toEqual(entries[0].afterValue);
  });
});
