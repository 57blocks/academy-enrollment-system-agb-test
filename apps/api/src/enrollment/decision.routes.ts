import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { secretaryOnly } from "../auth/session";
import { getRun, readiness, startRun } from "./decision.service";

export default async function decisionRoutes(app: FastifyInstance) {
  app.get("/api/cycles/:cycleId/decision-readiness", { onRequest: secretaryOnly }, async (req) => readiness(param(req, "cycleId")));
  app.post("/api/cycles/:cycleId/decision-runs", { onRequest: secretaryOnly }, async (req, reply) =>
    reply.status(202).send(await startRun(req.user!.id, param(req, "cycleId"), { ...app.appOptions, log: req.log })),
  );
  app.get("/api/decision-runs/:runId", { onRequest: secretaryOnly }, async (req) => getRun(param(req, "runId")));
}
