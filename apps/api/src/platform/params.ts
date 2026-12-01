import type { FastifyRequest } from "fastify";

/** Reads a path parameter from the request. */
export const param = (req: FastifyRequest, name: string): string => (req.params as Record<string, string>)[name];
