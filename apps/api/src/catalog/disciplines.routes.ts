import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { secretaryOnly } from "../auth/session";
import { createDiscipline, getDiscipline, listDisciplines, updateDiscipline } from "./disciplines.service";

export default async function disciplineRoutes(app: FastifyInstance) {
  app.get("/api/disciplines", { onRequest: secretaryOnly }, async (req) => listDisciplines(req.query as Record<string, unknown>));
  app.post("/api/disciplines", { onRequest: secretaryOnly }, async (req, reply) => reply.status(201).send(await createDiscipline(req.user!.id, req.body)));
  app.get("/api/disciplines/:disciplineId", { onRequest: secretaryOnly }, async (req) => getDiscipline(param(req, "disciplineId")));
  app.patch("/api/disciplines/:disciplineId", { onRequest: secretaryOnly }, async (req) => updateDiscipline(req.user!.id, param(req, "disciplineId"), req.body));
}
