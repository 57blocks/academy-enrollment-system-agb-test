import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import { AppError, COPY, parseBody } from "@enrollment/shared";
import { prisma } from "../platform/db";
import { SESSION_COOKIE, createSession, hashToken, requireAuth, setSessionCookie } from "./session";

// Every way the form can be wrong reads as the one PRD sign-in failure (AC-037); no schema wording reaches the user.
const signInFailed = { required_error: COPY.signInFailed, invalid_type_error: COPY.signInFailed };
const loginSchema = z.object({
  email: z.string(signInFailed).max(254, COPY.signInFailed),
  password: z.string(signInFailed).min(1, COPY.signInFailed).max(200, COPY.signInFailed),
});

let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= argon2.hash("not-a-real-password", { type: argon2.argon2id }));

export default async function authRoutes(app: FastifyInstance) {
  // Rate limit (DEC-005): 5 failures per account and 20 per IP in 15 minutes -> 429 RATE_LIMITED (see login-limiter.ts).
  const rateLimit = app.loginLimiter;
  app.post("/api/auth/login", async (req, reply) => {
    const body = parseBody(loginSchema, req.body);
    const email = body.email.trim().toLowerCase();
    if (rateLimit.isBlocked(email, req.ip)) throw new AppError(429, "RATE_LIMITED", "Too many sign-in attempts. Try again later.");

    // The attempt counts from now (before any await); a successful sign-in takes it back.
    const release = rateLimit.reserve(email, req.ip);
    const user = await prisma.user.findUnique({ where: { email } });
    const active = !!user && user.accountStatus === "active";
    let ok = false;
    try {
      // Unknown and inactive accounts verify against a dummy hash so every failure costs the same time.
      ok = await argon2.verify(active ? user.passwordHash : await dummyHash(), body.password);
    } catch {
      ok = false;
    }
    if (!ok || !active || !user) throw new AppError(401, "INVALID_CREDENTIALS", COPY.signInFailed);
    release();
    // Expired sessions are dead weight: drop them as logins come in.
    await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    const { token } = await createSession(user.id);
    setSessionCookie(reply, token);
    return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
  });

  app.post("/api/auth/logout", { onRequest: [requireAuth] }, async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE]!;
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/api/auth/me", { onRequest: [requireAuth] }, async (req) => ({ user: req.user }));
}
