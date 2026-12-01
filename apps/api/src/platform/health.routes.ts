import type { FastifyInstance } from "fastify";
import { PrismaClient } from "@prisma/client";
import { prisma } from "./db";

export default async function healthRoutes(app: FastifyInstance) {
  const opts = (app as any).appOptions as { databaseUrl?: string };
  const db = opts?.databaseUrl ? new PrismaClient({ datasources: { db: { url: opts.databaseUrl } } }) : prisma;
  if (db !== prisma) app.addHook("onClose", async () => db.$disconnect());

  app.get("/health", async (_req, reply) => {
    let timer: NodeJS.Timeout | undefined;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), 3000);
      });
      await Promise.race([db.$queryRaw`SELECT 1`, timeout]);
      return { status: "ok" };
    } catch {
      return reply.status(503).send({ status: "degraded" });
    } finally {
      clearTimeout(timer);
    }
  });
}
