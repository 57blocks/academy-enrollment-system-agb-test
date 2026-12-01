import type { Prisma } from "@prisma/client";
import type { Tx } from "../platform/db";

export type AuditAction =
  | "seat_capacity_changed" | "prerequisites_changed" | "completed_credits_changed" | "grade_average_changed"
  | "application_canceled" | "application_submitted" | "decision_run" | "decision_rerun" | "results_published";

/** INV-003: callable only with a transaction client, so the entry commits (or rolls back) with the change. */
export async function recordAudit(
  tx: Tx,
  e: { actorUserId: string; actionType: AuditAction; objectType: string; objectId: string; before?: Prisma.InputJsonValue | null; after?: Prisma.InputJsonValue | null; summary: string },
): Promise<void> {
  await tx.auditLogEntry.create({
    data: {
      actorUserId: e.actorUserId,
      actionType: e.actionType,
      objectType: e.objectType,
      objectId: e.objectId,
      beforeValue: e.before ?? undefined,
      afterValue: e.after ?? undefined,
      summary: e.summary,
      timestamp: new Date(),
    },
  });
}
