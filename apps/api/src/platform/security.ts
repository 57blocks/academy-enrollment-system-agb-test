import type { FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import { AppError, COPY } from "@enrollment/shared";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** Security headers and the Origin/Referer check for state-changing requests (DEC-014). */
export async function registerSecurity(app: FastifyInstance): Promise<void> {
  await app.register(helmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], frameAncestors: ["'none'"], objectSrc: ["'none'"], baseUri: ["'self'"] } },
    hsts: process.env.NODE_ENV === "production",
  });
  app.addHook("onRequest", async (req) => {
    if (SAFE.has(req.method)) return;
    const allowed = process.env.APP_ORIGIN;
    const origin = req.headers.origin ?? originOf(req.headers.referer);
    if (!allowed || !origin || origin !== allowed) throw new AppError(403, "FORBIDDEN", COPY.forbidden);
  });
}

function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}
