import type { FastifyInstance } from "fastify";
import { secretaryOnly } from "../auth/session";
import { getRun, readiness, startRun } from "./decision.service";

export default async function decisionRoutes(app: FastifyInstance) {
  app.get("/api/cycles/:cycleId/decision-readiness", { onRequest: secretaryOnly }, async (req) => readiness((req.params as any).cycleId));
  app.post("/api/cycles/:cycleId/decision-runs", { onRequest: secretaryOnly }, async (req, reply) =>
    reply.status(202).send(await startRun(req.user!.id, (req.params as any).cycleId, app.appOptions)),
  );
  app.get("/api/decision-runs/:runId", { onRequest: secretaryOnly }, async (req) => getRun((req.params as any).runId));
}
