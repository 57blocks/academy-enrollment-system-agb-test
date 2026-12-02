import type { FastifyError, FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { AppError, COPY } from "@enrollment/shared";

const DB_UNAVAILABLE_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028"]);
// Connection lost, query or transaction timed out, lock wait cancelled (55P03 lock_timeout, 57014 statement_timeout).
const DB_TIMEOUT_TEXT = /55P03|57014|canceling statement|timed out|timeout|connection (refused|reset|closed|terminated)|Can't reach database/i;

/** The database did not answer in time or cannot be reached: classified by error type, never by a message whitelist alone. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return DB_UNAVAILABLE_CODES.has(error.code) || (error.code === "P2010" && DB_TIMEOUT_TEXT.test(`${error.message} ${JSON.stringify(error.meta ?? {})}`));
  }
  if (error instanceof Prisma.PrismaClientUnknownRequestError) return DB_TIMEOUT_TEXT.test(error.message);
  return false;
}

export const unavailableBody = () => ({ code: "SERVICE_UNAVAILABLE", message: COPY.unavailable });

export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | Error, req, reply) => {
    if (error instanceof AppError) return reply.status(error.status).send(error.toBody());

    if (isDatabaseUnavailable(error)) {
      req.log.error({ err: error }, "database unavailable");
      return reply.status(503).send(unavailableBody());
    }
    const status = (error as FastifyError).statusCode;
    if (status && status >= 400 && status < 500) {
      const code = status === 413 ? "PAYLOAD_TOO_LARGE" : status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "BAD_REQUEST";
      return reply.status(status).send({ code, message: status === 413 ? "The request is too large." : COPY.requestUnreadable, fieldErrors: [] });
    }
    req.log.error({ err: error }, "unexpected error");
    return reply.status(500).send({ code: "INTERNAL_ERROR", message: COPY.unexpected });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ code: "NOT_FOUND", message: COPY.notFound }));
}
