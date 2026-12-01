import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { requireRole } from "../auth/session";

const secretaryOnly = [requireRole("secretary")]; // session + Secretary role on every route here (DEC-017)
import { changeCycleStatus, createCycle, getCycle, listCycles, updateCycle } from "./cycles.service";

export default async function cycleRoutes(app: FastifyInstance) {
  app.get("/api/cycles", { onRequest: secretaryOnly }, async (req) => listCycles(req.query as Record<string, unknown>));
  app.post("/api/cycles", { onRequest: secretaryOnly }, async (_req, reply) => reply.status(201).send(await createCycle(_req.body)));
  app.get("/api/cycles/:cycleId", { onRequest: secretaryOnly }, async (req) => getCycle(param(req, "cycleId")));
  app.patch("/api/cycles/:cycleId", { onRequest: secretaryOnly }, async (req) => updateCycle(param(req, "cycleId"), req.body));
  app.patch("/api/cycles/:cycleId/status", { onRequest: secretaryOnly }, async (req) => changeCycleStatus(param(req, "cycleId"), req.body));
}
