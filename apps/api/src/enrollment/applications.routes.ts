import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { studentOnly } from "../auth/session";
import { apply, browseOfferings, cancel, getMine, listMine, offeringDetail } from "./applications.service";

export default async function applicationRoutes(app: FastifyInstance) {
  app.get("/api/student/offerings", { onRequest: studentOnly }, async (req) => browseOfferings(req.user!.id));
  app.get("/api/student/offerings/:offeringId", { onRequest: studentOnly }, async (req) => offeringDetail(req.user!.id, param(req, "offeringId")));
  app.get("/api/student/applications", { onRequest: studentOnly }, async (req) => listMine(req.user!.id, req.query as Record<string, unknown>));
  app.post("/api/student/applications", { onRequest: studentOnly }, async (req, reply) => reply.status(201).send(await apply(req.user!.id, req.body)));
  app.get("/api/student/applications/:applicationId", { onRequest: studentOnly }, async (req) => getMine(req.user!.id, param(req, "applicationId")));
  app.post("/api/student/applications/:applicationId/cancellation", { onRequest: studentOnly }, async (req) => cancel(req.user!.id, param(req, "applicationId")));
}
