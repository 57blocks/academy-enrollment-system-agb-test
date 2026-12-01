import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, startApp, stopApps } from "../../test/helpers";

interface Endpoint { method: string; endpoint: string; auth: string; domain: string }
const contract: { endpoints: Endpoint[] } = JSON.parse(readFileSync(new URL("../../../../_contracts/api-routes.json", import.meta.url), "utf8"));
const protectedEndpoints = contract.endpoints.filter((e) => e.auth === "required");

let app: FastifyInstance;
beforeAll(async () => {
  app = await startApp();
});
afterAll(stopApps);

describe("auth coverage over the API contract", () => {
  it("AT-064 the contract has auth-required endpoints to check", () => {
    expect(protectedEndpoints.length).toBeGreaterThan(20);
  });

  it.each(protectedEndpoints.map((e) => [`${e.method} ${e.endpoint}`, e] as const))(
    "AT-064 %s without a session cookie → 401",
    async (_label, e) => {
      const url = e.endpoint.replace(/:[A-Za-z]+/g, "00000000-0000-4000-8000-000000000000");
      const body = e.method === "GET" ? undefined : {};
      const res = await new Client(app).request(e.method, url, body);
      expect(res.status).toBe(401);
      expect(res.body?.code).toBeTruthy();
    },
  );

  it("AT-064 public endpoints stay reachable without a session", async () => {
    const publicOnes = contract.endpoints.filter((e) => e.auth === "public" && e.method === "GET");
    for (const e of publicOnes) expect((await new Client(app).get(e.endpoint)).status).not.toBe(401);
  });
});
