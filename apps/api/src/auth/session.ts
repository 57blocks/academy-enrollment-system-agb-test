import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError, COPY } from "@enrollment/shared";
import { prisma } from "../platform/db";
import { sessionCookieSecure } from "../platform/production-config";

export const SESSION_COOKIE = "session";
export const SESSION_TTL_MS = 12 * 3_600_000;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "student" | "secretary";
}
declare module "fastify" {
  interface FastifyRequest {
    user?: SessionUser;
  }
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: sessionCookieSecure(),
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

/** onRequest hook: resolves the session cookie to req.user or answers 401. */
export async function requireAuth(req: FastifyRequest): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw new AppError(401, "UNAUTHENTICATED", COPY.unauthenticated);
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!session || session.expiresAt.getTime() <= Date.now() || session.user.accountStatus !== "active") {
    throw new AppError(401, "UNAUTHENTICATED", COPY.unauthenticated);
  }
  const u = session.user;
  req.user = { id: u.id, name: u.name, email: u.email, role: u.role };
}

/** DEC-017: the role is declared on the route; the wrong role answers 403 FORBIDDEN. */
export const requireRole = (role: "student" | "secretary") => async (req: FastifyRequest): Promise<void> => {
  await requireAuth(req);
  if (req.user!.role !== role) throw new AppError(403, "FORBIDDEN", COPY.forbidden);
};
export const studentOnly = [requireRole("student")];
export const secretaryOnly = [requireRole("secretary")];
