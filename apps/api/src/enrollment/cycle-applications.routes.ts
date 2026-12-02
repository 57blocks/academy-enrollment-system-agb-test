import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { secretaryOnly } from "../auth/session";
import { listCycleApplications } from "./applications.service";

export default async function cycleApplicationRoutes(app: FastifyInstance) {
  app.get("/api/cycles/:cycleId/applications", { onRequest: secretaryOnly }, async (req) =>
    listCycleApplications(param(req, "cycleId"), req.query as Record<string, unknown>),
  );
}
