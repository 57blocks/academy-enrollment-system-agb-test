import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import { AppError, COPY, parseBody } from "@enrollment/shared";
import { prisma } from "../platform/db";
import { SESSION_COOKIE, createSession, hashToken, requireAuth, setSessionCookie } from "./session";

const loginSchema = z.object({
  email: z.string().max(254),
  password: z.string().min(1).max(200),
});

export default async function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/login", async (req, reply) => {
    const body = parseBody(loginSchema, req.body);
    const email = body.email.trim().toLowerCase();
    if (app.loginLimiter.isBlocked(email, req.ip)) throw new AppError(429, "RATE_LIMITED", "Too many sign-in attempts. Try again later.");

    const user = await prisma.user.findUnique({ where: { email } });
    let ok = false;
    if (user && user.accountStatus === "active") {
      try {
        ok = await argon2.verify(user.passwordHash, body.password);
      } catch {
        ok = false;
      }
    }
    if (!ok || !user) {
      app.loginLimiter.recordFailure(email, req.ip);
      throw new AppError(401, "INVALID_CREDENTIALS", COPY.signInFailed);
    }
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
