import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, bruno, closeCreatedOpenCycles, makeCycle, makeDiscipline, makeOffering, makeStudent, prisma, secretary, startApp, stopApps, uid } from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
let stu: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
  stu = await bruno(app);
});
afterAll(async () => {
  await closeCreatedOpenCycles();
  await stopApps();
});

const HUGE = "x".repeat(10_000);
// Invalid for every typed field: wrong JSON types, nested junk, oversize text, NaN/Infinity encoded as JSON text.
// (A number is a valid value for some int fields and a string for some text fields, so each kind gets its own wrong-type probe below.)
const WRONG_TYPES: unknown[] = [-1, 1.5, true, [], {}, [1], { a: 1 }, HUGE, ""];
const wrongTypeFor = (kind: FieldSpec["kind"]): unknown[] => (kind === "string" ? [123] : kind === "int" ? ["123"] : [123, "123"]);

type FieldSpec = { name: string; kind: "string" | "int" | "list"; nullable?: boolean; optional?: boolean };
interface Target {
  label: string;
  method: "POST" | "PUT" | "PATCH";
  url: () => Promise<string> | string;
  valid: () => Promise<Record<string, unknown>> | Record<string, unknown>;
  fields: FieldSpec[];
  counts: () => Promise<number[]>;
}

const tables = async () => [
  await prisma.discipline.count(),
  await prisma.offering.count(),
  await prisma.enrollmentCycle.count(),
  await prisma.application.count(),
  await prisma.disciplinePrerequisite.count(),
  await prisma.academicProfileDiscipline.count(),
  await prisma.auditLogEntry.count(),
];

const targets: Target[] = [
  {
    label: "POST /api/disciplines",
    method: "POST",
    url: () => "/api/disciplines",
    valid: () => ({ code: `F${uid()}`, name: "Fuzz", creditValue: 3, prerequisiteIds: [] }),
    fields: [{ name: "code", kind: "string" }, { name: "name", kind: "string" }, { name: "creditValue", kind: "int" }, { name: "prerequisiteIds", kind: "list" }],
    counts: tables,
  },
  {
    label: "POST /api/offerings",
    method: "POST",
    url: () => "/api/offerings",
    valid: async () => ({ disciplineId: (await makeDiscipline()).id, academicPeriod: `F${uid()}`, sectionCode: "A", seatCapacity: 3 }),
    fields: [{ name: "disciplineId", kind: "string" }, { name: "academicPeriod", kind: "string" }, { name: "sectionCode", kind: "string" }, { name: "seatCapacity", kind: "int" }],
    counts: tables,
  },
  {
    label: "POST /api/cycles",
    method: "POST",
    url: () => "/api/cycles",
    valid: () => ({ cycleNumber: 1, academicPeriod: `F${uid()}`, applicationStartAt: "2030-01-01T09:00:00Z", applicationEndAt: "2030-02-01T09:00:00Z" }),
    fields: [{ name: "cycleNumber", kind: "int" }, { name: "academicPeriod", kind: "string" }, { name: "applicationStartAt", kind: "string" }, { name: "applicationEndAt", kind: "string" }],
    counts: tables,
  },
  {
    label: "PUT /api/students/:id/academic-profile",
    method: "PUT",
    url: async () => `/api/students/${(await makeStudent()).id}/academic-profile`,
    valid: () => ({ completedCredits: 10, gradeAverage: 7, completedDisciplineIds: [] }),
    fields: [{ name: "completedCredits", kind: "int", nullable: true }, { name: "gradeAverage", kind: "int", nullable: true }, { name: "completedDisciplineIds", kind: "list" }],
    counts: tables,
  },
];

async function expectRejected(client: Client, t: Target, field: FieldSpec, value: unknown | undefined) {
  const url = await t.url();
  const body: Record<string, unknown> = { ...(await t.valid()) };
  const before = await t.counts(); // after arranging fixtures (valid() may create a discipline / student)
  if (value === undefined) delete body[field.name];
  else body[field.name] = value;
  const res = await client.request(t.method, url, body);
  const where = `${t.label} ${field.name}=${value === undefined ? "<missing>" : JSON.stringify(value)?.slice(0, 40)}`;
  expect(res.status, `${where} → ${res.raw?.slice(0, 120)}`).toBe(400);
  expect(Array.isArray(res.body?.fieldErrors), `${where} must carry fieldErrors`).toBe(true);
  expect(await t.counts(), `${where} must not write rows`).toEqual(before);
}

describe("write endpoints reject invalid input (fuzz)", () => {
  for (const t of targets) {
    it(`AT-081 ${t.label}: schema-generated invalid bodies → 400 with fieldErrors, never 500, row counts unchanged`, async () => {
      for (const field of t.fields) {
        const values: (unknown | undefined)[] = [...WRONG_TYPES, ...wrongTypeFor(field.kind), ...(field.nullable ? [] : [null]), ...(field.optional ? [] : [undefined])];
        for (const value of values) {
          // An empty list is a valid list; 1.5 is a valid grade average; everything else here must be refused.
          if (field.kind === "list" && Array.isArray(value) && value.length === 0) continue;
          if (field.name === "gradeAverage" && value === 1.5) continue;
          await expectRejected(sec, t, field, value);
        }
      }
    });
  }

  it("AT-081 non-JSON payloads (NaN / Infinity / truncated) → 400, never 500", async () => {
    for (const raw of ["NaN", '{"seatCapacity": NaN}', '{"creditValue": Infinity}', '{"code": ', "[]", "null"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/disciplines",
        headers: { origin: process.env.APP_ORIGIN!, cookie: sec.cookie!, "content-type": "application/json" },
        payload: raw,
      });
      expect(res.statusCode, raw).toBe(400);
    }
  });

  it("AT-081 POST /api/student/applications: wrong-typed or missing offeringId → 400 with fieldErrors, never 500, no application created", async () => {
    const period = `F${uid()}`;
    await makeOffering({ academicPeriod: period });
    await makeCycle({ academicPeriod: period, status: "open_for_applications" });
    const before = await prisma.application.count();
    for (const offeringId of [123, true, null, [], {}, [1], HUGE, "", undefined]) {
      const res = await stu.post("/api/student/applications", offeringId === undefined ? {} : { offeringId });
      expect(res.status, JSON.stringify(offeringId)?.slice(0, 30)).toBe(400);
      expect(Array.isArray(res.body?.fieldErrors)).toBe(true);
    }
    expect(await prisma.application.count()).toBe(before);
  });
});
