import type { FastifyInstance } from "fastify";
import { param } from "../platform/params";
import { secretaryOnly, studentOnly } from "../auth/session";
import { prisma } from "../platform/db";
import { listStudents, saveProfile, studentView } from "./academic.service";

export default async function academicRoutes(app: FastifyInstance) {
  app.get("/api/students", { onRequest: secretaryOnly }, async (req) => listStudents(req.query as Record<string, unknown>));
  app.get("/api/students/:studentId", { onRequest: secretaryOnly }, async (req) => studentView(prisma, param(req, "studentId")));
  app.put("/api/students/:studentId/academic-profile", { onRequest: secretaryOnly }, async (req) =>
    saveProfile(req.user!.id, param(req, "studentId"), req.body),
  );
  // INV-007: the endpoint takes no student id — it reads the signed-in student's own record.
  app.get("/api/me/academic-profile", { onRequest: studentOnly }, async (req) => studentView(prisma, req.user!.id));
}
