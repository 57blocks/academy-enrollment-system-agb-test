import type { FastifyInstance } from "fastify";
import { AppError, COPY } from "@enrollment/shared";
import { unavailableBody } from "./error-handler";

/** A request that has not been answered after this long is answered 503 (the database is not responding). */
export const REQUEST_DEADLINE_MS = 20_000;

/**
 * Bounded answer time. A hanging dependency (database accepts the connection and never replies) must not hold the
 * client forever: after the deadline the client gets the friendly 503. The outcome of a write that was already in
 * flight is unknown (it may still commit when the database comes back), which is what a timeout means.
 * /health has its own 3-second probe.
 */
export function installRequestDeadline(app: FastifyInstance, deadlineMs = Number(process.env.REQUEST_DEADLINE_MS) || REQUEST_DEADLINE_MS): void {
  const timers = new WeakMap<object, NodeJS.Timeout>();
  app.addHook("onRequest", async (req, reply) => {
    if (req.url === "/health") return;
    const timer = setTimeout(() => {
      if (reply.sent || reply.raw.headersSent || reply.raw.writableEnded) return;
      req.log.error({ url: req.url, deadlineMs }, "request deadline exceeded");
      void reply.status(503).send(unavailableBody());
    }, deadlineMs);
    timer.unref();
    timers.set(req, timer);
    reply.raw.once("close", () => clearTimeout(timer));
  });
  app.addHook("onResponse", async (req) => {
    const t = timers.get(req);
    if (t) clearTimeout(t);
  });
}

const hasNul = (v: unknown): boolean => {
  if (typeof v === "string") return v.includes("\u0000");
  if (Array.isArray(v)) return v.some(hasNul);
  if (v && typeof v === "object") return Object.values(v).some(hasNul);
  return false;
};

/**
 * PostgreSQL text cannot hold a NUL character; one reaching the database is a 500. Every string of the request body,
 * query string and path parameters is checked once here, so no endpoint (present or future) depends on its own field list.
 */
export function installInputGuard(app: FastifyInstance): void {
  app.addHook("preValidation", async (req) => {
    for (const [where, value] of [["body", req.body], ["query", req.query], ["params", req.params]] as const) {
      if (!hasNul(value)) continue;
      const field =
        value && typeof value === "object" ? (Object.entries(value).find(([, v]) => hasNul(v))?.[0] ?? where) : where;
      throw new AppError(400, "VALIDATION_ERROR", COPY.unsupportedCharacters, [{ field, message: COPY.unsupportedCharacters }]);
    }
  });
}
