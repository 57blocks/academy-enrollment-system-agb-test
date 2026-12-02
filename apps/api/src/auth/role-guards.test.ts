/**
 * AT-064 / DEC-017: every auth-required path is refused without a session (401) and with the wrong role (403).
 * Paths are written out literally (one row per contract endpoint) so a reader — and the delivery check — can see
 * which path each assertion covers. auth-coverage.test.ts derives the same 401 list from the contract instead.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, ana, secretary, startApp, stopApps } from "../../test/helpers";

const ID = "00000000-0000-4000-8000-000000000000";

/** Secretary-only paths: a Student session must get 403. */
const SECRETARY_ONLY: Array<[string, string]> = [
  ["GET", "/api/disciplines"],
  ["POST", "/api/disciplines"],
  ["GET", `/api/disciplines/${ID}`],
  ["PATCH", `/api/disciplines/${ID}`],
  ["GET", "/api/offerings"],
  ["POST", "/api/offerings"],
  ["GET", `/api/offerings/${ID}`],
  ["PATCH", `/api/offerings/${ID}`],
  ["GET", "/api/students"],
  ["GET", `/api/students/${ID}`],
  ["PUT", `/api/students/${ID}/academic-profile`],
  ["GET", "/api/cycles"],
  ["POST", "/api/cycles"],
  ["GET", `/api/cycles/${ID}`],
  ["PATCH", `/api/cycles/${ID}`],
  ["PATCH", `/api/cycles/${ID}/status`],
  ["GET", `/api/cycles/${ID}/applications`],
  ["GET", `/api/cycles/${ID}/decision-readiness`],
  ["POST", `/api/cycles/${ID}/decision-runs`],
  ["GET", `/api/decision-runs/${ID}`],
  ["GET", `/api/cycles/${ID}/results`],
  ["POST", `/api/cycles/${ID}/publication`],
  ["GET", "/api/audit-log"],
];

/** Student-only paths: a Secretary session must get 403. */
const STUDENT_ONLY: Array<[string, string]> = [
  ["GET", "/api/me/academic-profile"],
  ["GET", "/api/student/offerings"],
  ["GET", `/api/student/offerings/${ID}`],
  ["GET", "/api/student/applications"],
  ["POST", "/api/student/applications"],
  ["GET", `/api/student/applications/${ID}`],
  ["POST", `/api/student/applications/${ID}/cancellation`],
];

/** Any signed-in role. */
const ANY_ROLE: Array<[string, string]> = [
  ["GET", "/api/auth/me"],
  ["POST", "/api/auth/logout"],
];

const bodyFor = (method: string) => (method === "GET" ? undefined : {});

let app: FastifyInstance;
let student: Client;
let sec: Client;

beforeAll(async () => {
  app = await startApp();
  student = await ana(app);
  sec = await secretary(app);
});
afterAll(stopApps);

describe("AT-064 role guards per path", () => {
  it.each([...SECRETARY_ONLY, ...STUDENT_ONLY, ...ANY_ROLE])("%s %s without a session → 401", async (method, url) => {
    const res = await new Client(app).request(method, url, bodyFor(method));
    expect(res.status).toBe(401);
  });

  it.each(SECRETARY_ONLY)("%s %s with a Student session → 403 FORBIDDEN", async (method, url) => {
    const res = await student.request(method, url, bodyFor(method));
    expect(res.status).toBe(403);
    expect(res.body?.code).toBe("FORBIDDEN");
  });

  it.each(STUDENT_ONLY)("%s %s with a Secretary session → 403 FORBIDDEN", async (method, url) => {
    const res = await sec.request(method, url, bodyFor(method));
    expect(res.status).toBe(403);
    expect(res.body?.code).toBe("FORBIDDEN");
  });
});
