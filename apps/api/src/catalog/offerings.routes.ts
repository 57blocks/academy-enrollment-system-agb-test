import type { FastifyInstance } from "fastify";
import { secretaryOnly } from "../auth/session";
import { createOffering, getOffering, listOfferings, updateOffering } from "./offerings.service";

export default async function offeringRoutes(app: FastifyInstance) {
  app.get("/api/offerings", { onRequest: secretaryOnly }, async (req) => listOfferings(req.query as Record<string, unknown>));
  app.post("/api/offerings", { onRequest: secretaryOnly }, async (req, reply) => reply.status(201).send(await createOffering(req.body)));
  app.get("/api/offerings/:offeringId", { onRequest: secretaryOnly }, async (req) => getOffering((req.params as any).offeringId));
  app.patch("/api/offerings/:offeringId", { onRequest: secretaryOnly }, async (req) => updateOffering(req.user!.id, (req.params as any).offeringId, req.body));
}
