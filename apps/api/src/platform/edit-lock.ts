import { AppError, COPY } from "@enrollment/shared";
import type { Tx } from "./db";

/** Advisory-lock key serialising "start a decision run" (exclusive) against setup writes (shared). */
export const EDIT_LOCK_KEY = 7_301_001;

/**
 * INV-005: every setup/preload write calls this first, inside its own transaction.
 * The shared advisory lock makes a concurrent run start wait for this write to commit (or this write see the lock row).
 */
export async function assertNotLocked(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(${EDIT_LOCK_KEY}::bigint)`;
  const lock = await tx.editLock.findFirst();
  if (lock) throw new AppError(423, "EDIT_LOCKED", COPY.editLocked);
}

/** Taken by the transaction that creates the lock row. */
export async function lockForRunStart(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${EDIT_LOCK_KEY}::bigint)`;
}
