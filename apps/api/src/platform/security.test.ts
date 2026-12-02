import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, appOrigin, secretary, startApp, stopApps } from "../../test/helpers";

let app: FastifyInstance;
beforeAll(async () => {
  app = await startApp();
});
afterAll(stopApps);

describe("request hardening (DEC-014)", () => {
  it("AT-089 responses carry X-Content-Type-Options nosniff and frame-ancestors 'none'; a POST with a foreign Origin → 403", async () => {
    const res = await new Client(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    const csp = String(res.headers["content-security-policy"] ?? "");
    expect(csp).toContain("frame-ancestors 'none'");

    const sec = await secretary(app);
    const logout = await sec.post("/api/auth/logout");
    expect(logout.status).toBe(200);
    const again = await secretary(app);
    const foreign = await again.request("POST", "/api/auth/logout", undefined, { origin: "https://evil.example" });
    expect(foreign.status).toBe(403);
    const missingOrigin = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "secretary@example.edu", password: "x" } });
    expect(missingOrigin.statusCode).toBe(403);
    const sameOrigin = await new Client(app).post("/api/auth/login", { email: "secretary@example.edu", password: "wrong" });
    expect(sameOrigin.status).toBe(401); // not blocked by the CSRF check
    // localhost and 127.0.0.1 are one machine: the other spelling of the configured loopback origin is accepted,
    // a different port or a foreign host is not.
    const u = new URL(appOrigin());
    const twin = `${u.protocol}//${u.hostname === "localhost" ? "127.0.0.1" : "localhost"}${u.port ? `:${u.port}` : ""}`;
    expect((await new Client(app).request("POST", "/api/auth/login", { email: "secretary@example.edu", password: "wrong" }, { origin: twin })).status).toBe(401);
    const otherPort = `${u.protocol}//${u.hostname}:${Number(u.port || 80) + 1}`;
    expect((await new Client(app).request("POST", "/api/auth/login", { email: "secretary@example.edu", password: "wrong" }, { origin: otherPort })).status).toBe(403);
  });
});
