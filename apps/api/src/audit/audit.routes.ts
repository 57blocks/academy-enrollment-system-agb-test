import type { FastifyInstance } from "fastify";
import { prisma } from "../platform/db";
import { pageOf, parsePage } from "../platform/pagination";
import { requireRole } from "../auth/session";

const secretaryOnly = [requireRole("secretary")]; // session + Secretary role on every route here (DEC-017)

export default async function auditRoutes(app: FastifyInstance) {
  app.get("/api/audit-log", { onRequest: secretaryOnly }, async (req) => {
    const p = parsePage(req.query as Record<string, unknown>);
    const [rows, total] = await Promise.all([
      prisma.auditLogEntry.findMany({ orderBy: [{ timestamp: "desc" }, { id: "desc" }], skip: p.skip, take: p.take }),
      prisma.auditLogEntry.count(),
    ]);
    const users = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorUserId))] } }, select: { id: true, name: true } });
    const names = new Map(users.map((u) => [u.id, u.name]));
    const items = rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      actor: { id: r.actorUserId, name: names.get(r.actorUserId) ?? r.actorUserId },
      actionType: r.actionType,
      objectType: r.objectType,
      objectId: r.objectId,
      summary: r.summary,
      before: r.beforeValue,
      after: r.afterValue,
    }));
    return pageOf(items, total, p);
  });
}
