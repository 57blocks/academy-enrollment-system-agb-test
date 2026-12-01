import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { secretary, startApp, stopApps, type Client } from "../../test/helpers";
import { parsePage } from "./pagination";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);

describe("parsePage", () => {
  it("rejects a page whose offset is not a safe integer with a 400 VALIDATION_ERROR", () => {
    expect(() => parsePage({ page: "99999999999999999999" })).toThrowError(/page/);
    expect(() => parsePage({ page: String(Number.MAX_SAFE_INTEGER) })).toThrowError(/page/);
  });
  it("still accepts ordinary pages", () => {
    expect(parsePage({ page: "3", pageSize: "10" })).toMatchObject({ page: 3, skip: 20, take: 10 });
  });
});

describe("list endpoints with an absurd page", () => {
  it("answer 400 instead of 500", async () => {
    const res = await sec.get("/api/students?page=99999999999999999999");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});
