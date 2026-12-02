import { PrismaClient, Prisma } from "@prisma/client";
import { loadRootEnv } from "../env";

/**
 * Timeouts for a database that stops answering (TCP open, no reply): without them a request on an already open
 * pooled connection waits forever. Values already present in the connection string win.
 *  - connect_timeout: seconds to open a connection; pool_timeout: seconds to wait for a free pooled connection;
 *  - socket_timeout: seconds one query may take on the wire;
 *  - lock_timeout / statement_timeout (server side): a query stuck behind a table lock or running too long is cancelled.
 */
export function withDatabaseTimeouts(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const u = new URL(url);
    const defaults: Record<string, string> = { connect_timeout: "5", pool_timeout: "10", socket_timeout: "20" };
    for (const [k, v] of Object.entries(defaults)) if (!u.searchParams.has(k)) u.searchParams.set(k, v);
    if (!u.searchParams.has("options")) u.searchParams.set("options", "-c lock_timeout=15000 -c statement_timeout=25000");
    return u.toString();
  } catch {
    return url;
  }
}

loadRootEnv();
export const prisma = new PrismaClient({ datasourceUrl: withDatabaseTimeouts(process.env.DATABASE_URL) });
export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Prisma.TransactionClient;

/** Run `fn` in one interactive transaction (DEC-011: a write and its audit entry commit together). */
export function transaction<T>(fn: (tx: Tx) => Promise<T>, options?: { timeout?: number }): Promise<T> {
  return prisma.$transaction(fn, { maxWait: 10_000, timeout: options?.timeout ?? 30_000 });
}
