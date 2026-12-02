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
    if (!allowed || !origin || !sameOrigin(origin, allowed)) throw new AppError(403, "FORBIDDEN", COPY.forbidden);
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

const LOOPBACK = new Set(["localhost", "127.0.0.1"]);
/** Exact match, except that localhost and 127.0.0.1 are the same machine (same scheme and port) when APP_ORIGIN is loopback. */
function sameOrigin(origin: string, allowed: string): boolean {
  if (origin === allowed) return true;
  try {
    const a = new URL(origin);
    const b = new URL(allowed);
    return LOOPBACK.has(a.hostname) && LOOPBACK.has(b.hostname) && a.protocol === b.protocol && a.port === b.port;
  } catch {
    return false;
  }
}
