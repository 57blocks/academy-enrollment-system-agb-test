import { createHash } from "node:crypto";
import argon2 from "argon2";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, prisma, seedPassword, secretary, startApp, stopApps, uid } from "../../test/helpers";

let app: FastifyInstance;
beforeAll(async () => {
  app = await startApp();
});
afterAll(stopApps);

const WRONG = { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." };

async function makeLoginUser(accountStatus: "active" | "inactive", password = seedPassword()) {
  const id = `L${uid()}`.toUpperCase();
  return prisma.user.create({
    data: { id, role: "student", name: `Login ${id}`, email: `${id.toLowerCase()}@test.example`, passwordHash: await argon2.hash(password, { type: argon2.argon2id }), accountStatus },
  });
}

describe("sign-in", () => {
  it("AT-061 POST /api/auth/login wrong password → 401 INVALID_CREDENTIALS “Email or password is incorrect.” and no Set-Cookie; an inactive account with the correct password → same 401", async () => {
    const wrongPassword = await new Client(app).post("/api/auth/login", { email: "secretary@example.edu", password: "definitely-wrong" });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toMatchObject(WRONG);
    expect(wrongPassword.setCookie).toEqual([]);

    const unknown = await new Client(app).post("/api/auth/login", { email: `nobody-${uid()}@example.edu`, password: "x" });
    expect(unknown.status).toBe(401);
    expect(unknown.body).toMatchObject(WRONG); // no account enumeration

    const inactive = await makeLoginUser("inactive");
    const refused = await new Client(app).post("/api/auth/login", { email: inactive.email, password: seedPassword() });
    expect(refused.status).toBe(401);
    expect(refused.body).toMatchObject(WRONG);
    expect(refused.setCookie).toEqual([]);

    const active = await makeLoginUser("active");
    const ok = await new Client(app).post("/api/auth/login", { email: active.email, password: seedPassword() });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ id: active.id, role: "student", email: active.email });
  });

  it("AT-062 5 failed attempts for one email in 15 minutes still answer 401; the 6th → 429 RATE_LIMITED; 20 failures from one IP across emails → 429 (window via injected clock)", async () => {
    let now = Date.now();
    const limited = await startApp({ clock: () => new Date(now) });

    const email = `target-${uid()}@example.edu`;
    const sameIpDifferentTimes = new Client(limited, undefined, "10.200.1.1");
    for (let i = 1; i <= 5; i++) {
      now += 1000;
      const res = await sameIpDifferentTimes.post("/api/auth/login", { email, password: "nope" });
      expect(res.status, `attempt ${i}`).toBe(401);
    }
    const sixth = await sameIpDifferentTimes.post("/api/auth/login", { email, password: "nope" });
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe("RATE_LIMITED");
    // the limit is per account: another account from another IP is unaffected
    const other = await new Client(limited, undefined, "10.200.1.2").post("/api/auth/login", { email: `other-${uid()}@example.edu`, password: "nope" });
    expect(other.status).toBe(401);
    // a correct password does not bypass the limiter while it is active
    const user = await makeLoginUser("active");
    for (let i = 0; i < 5; i++) await new Client(limited, undefined, `10.200.2.${i + 1}`).post("/api/auth/login", { email: user.email, password: "nope" });
    const correctButLimited = await new Client(limited, undefined, "10.200.2.99").post("/api/auth/login", { email: user.email, password: seedPassword() });
    expect(correctButLimited.status).toBe(429);
    // the window slides: after 15 minutes the account may try again
    now += 15 * 60_000 + 1000;
    const afterWindow = await sameIpDifferentTimes.post("/api/auth/login", { email, password: "nope" });
    expect(afterWindow.status).toBe(401);

    // per IP: 20 failures across different emails, then the 21st is refused
    const ipClient = new Client(limited, undefined, "10.201.0.1");
    for (let i = 1; i <= 20; i++) {
      now += 500;
      const res = await ipClient.post("/api/auth/login", { email: `ip-${uid()}-${i}@example.edu`, password: "nope" });
      expect(res.status, `ip attempt ${i}`).toBe(401);
    }
    const blocked = await ipClient.post("/api/auth/login", { email: `ip-${uid()}-21@example.edu`, password: "nope" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("RATE_LIMITED");
    now += 15 * 60_000 + 1000;
    const recovered = await ipClient.post("/api/auth/login", { email: `ip-${uid()}-22@example.edu`, password: "nope" });
    expect(recovered.status).toBe(401);
  });

  it("concurrent wrong-password attempts for one email: only 5 are verified, the rest → 429 (the attempt counts before the password check)", async () => {
    const limited = await startApp();
    const email = `race-${uid()}@example.edu`;
    const client = new Client(limited, undefined, "10.203.0.1");
    const results = await Promise.all(Array.from({ length: 12 }, () => client.post("/api/auth/login", { email, password: "nope" })));
    expect(results.filter((r) => r.status === 401)).toHaveLength(5);
    expect(results.filter((r) => r.status === 429)).toHaveLength(7);
  });

  it("a successful sign-in does not count against the limit", async () => {
    const limited = await startApp();
    const user = await makeLoginUser("active");
    const client = new Client(limited, undefined, "10.203.0.2");
    for (let i = 0; i < 8; i++) expect((await client.post("/api/auth/login", { email: user.email, password: seedPassword() })).status).toBe(200);
  });

  it("an unknown or inactive account still pays for a password verification (no timing tell)", async () => {
    const verify = vi.spyOn(argon2, "verify");
    try {
      await new Client(app).post("/api/auth/login", { email: `nobody-${uid()}@example.edu`, password: "x" });
      expect(verify).toHaveBeenCalledTimes(1);
      const inactive = await makeLoginUser("inactive");
      const res = await new Client(app).post("/api/auth/login", { email: inactive.email, password: seedPassword() });
      expect(res.status).toBe(401);
      expect(verify).toHaveBeenCalledTimes(2);
    } finally {
      verify.mockRestore();
    }
  });

  it("signing in removes expired session rows", async () => {
    const user = await makeLoginUser("active");
    const stale = await prisma.session.create({ data: { tokenHash: `stale-${uid()}`, userId: user.id, expiresAt: new Date(Date.now() - 60_000) } });
    expect((await new Client(app).post("/api/auth/login", { email: user.email, password: seedPassword() })).status).toBe(200);
    expect(await prisma.session.findUnique({ where: { id: stale.id } })).toBeNull();
  });

  it("AT-088 login sets cookie `session` httpOnly, SameSite=Lax (Secure when SESSION_COOKIE_SECURE=true); the sessions table stores only the sha256 of the token; a session older than 12 h → 401", async () => {
    const client = new Client(app);
    const res = await client.post("/api/auth/login", { email: "secretary@example.edu", password: seedPassword() });
    expect(res.status).toBe(200);
    const cookie = res.setCookie.find((c) => c.startsWith("session="))!;
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    expect(cookie).toMatch(/;\s*Path=\//i);
    if (process.env.SESSION_COOKIE_SECURE === "true") expect(cookie).toMatch(/;\s*Secure/i);
    else expect(cookie).not.toMatch(/;\s*Secure/i);

    const token = cookie.split(";")[0].slice("session=".length);
    const hash = createHash("sha256").update(token).digest("hex");
    const stored = await prisma.session.findUnique({ where: { tokenHash: hash } });
    expect(stored).not.toBeNull();
    expect(await prisma.session.findFirst({ where: { tokenHash: token } })).toBeNull(); // the raw token is never stored
    const lifetime = stored!.expiresAt.getTime() - stored!.createdAt.getTime();
    expect(Math.abs(lifetime - 12 * 3_600_000)).toBeLessThan(60_000);

    client.cookie = `session=${token}`;
    expect((await client.get("/api/auth/me")).status).toBe(200);
    await prisma.session.update({ where: { id: stored!.id }, data: { createdAt: new Date(Date.now() - 12 * 3_600_000 - 60_000), expiresAt: new Date(Date.now() - 60_000) } });
    const expired = await client.get("/api/auth/me");
    expect(expired.status).toBe(401);

    // logout deletes the session row
    const again = await secretary(app);
    const tokenHash = createHash("sha256").update(again.cookie!.slice("session=".length)).digest("hex");
    expect(await prisma.session.count({ where: { tokenHash } })).toBe(1);
    expect((await again.post("/api/auth/logout")).status).toBe(200);
    expect(await prisma.session.count({ where: { tokenHash } })).toBe(0);
    expect((await again.get("/api/auth/me")).status).toBe(401);
  });
});
