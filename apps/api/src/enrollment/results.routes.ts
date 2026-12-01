import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { secretaryOnly } from "../auth/session";
import { cycleResults, publish } from "./results.service";

export default async function resultsRoutes(app: FastifyInstance) {
  app.get("/api/cycles/:cycleId/results", { onRequest: secretaryOnly }, async (req) => cycleResults(param(req, "cycleId")));
  app.post("/api/cycles/:cycleId/publication", { onRequest: secretaryOnly }, async (req) => publish(req.user!.id, param(req, "cycleId")));
}
