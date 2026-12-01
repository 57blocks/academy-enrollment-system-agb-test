import type { FastifyError, FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { AppError, COPY } from "@enrollment/shared";

export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | Error, req, reply) => {
    if (error instanceof AppError) return reply.status(error.status).send(error.toBody());

    if (error instanceof Prisma.PrismaClientInitializationError || (error instanceof Prisma.PrismaClientKnownRequestError && ["P1001", "P1002", "P1008", "P1017", "P2024"].includes(error.code))) {
      req.log.error({ err: error }, "database unavailable");
      return reply.status(503).send({ code: "SERVICE_UNAVAILABLE", message: "The service is temporarily unavailable. Try again." });
    }
    const status = (error as FastifyError).statusCode;
    if (status && status >= 400 && status < 500) {
      const code = status === 413 ? "PAYLOAD_TOO_LARGE" : status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "BAD_REQUEST";
      return reply.status(status).send({ code, message: status === 413 ? "The request is too large." : "The request could not be read.", fieldErrors: [] });
    }
    req.log.error({ err: error }, "unexpected error");
    return reply.status(500).send({ code: "INTERNAL_ERROR", message: "Something went wrong. Try again." });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ code: "NOT_FOUND", message: COPY.notFound }));
}
