import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, startApp, stopApps } from "../../test/helpers";

let app: FastifyInstance;
beforeAll(async () => {
  app = await startApp();
});
afterAll(stopApps);

describe("GET /health", () => {
  it("AT-090 → 200 {status: ok} without a session; with the database unreachable → 503 {status: degraded}", async () => {
    const ok = await new Client(app).get("/health");
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ status: "ok" });

    // A second app whose Prisma client points at a port nobody listens on = "database stopped".
    const broken = await startApp({ databaseUrl: "postgresql://nobody:nobody@127.0.0.1:1/none?connect_timeout=2" });
    const down = await new Client(broken).get("/health");
    expect(down.status).toBe(503);
    expect(down.body).toEqual({ status: "degraded" });
  });

  it("does not leave its 3-second timeout timer pending after a probe", async () => {
    const before = process.getActiveResourcesInfo().filter((r) => r === "Timeout").length;
    await new Client(app).get("/health");
    const after = process.getActiveResourcesInfo().filter((r) => r === "Timeout").length;
    expect(after).toBeLessThanOrEqual(before);
  });
});
