import { PrismaClient, Prisma } from "@prisma/client";

export const prisma = new PrismaClient();
export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Prisma.TransactionClient;

/** Run `fn` in one interactive transaction (DEC-011: a write and its audit entry commit together). */
export function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { maxWait: 10_000, timeout: 30_000 });
}
