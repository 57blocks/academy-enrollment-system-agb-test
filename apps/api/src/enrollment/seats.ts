import { AppError, COPY } from "@enrollment/shared";
import type { Db } from "../platform/db";

/**
 * INV-004: seats an offering still has in a cycle = capacity minus students enrolled in it by EARLIER published
 * cycles of the same period, floored at 0 (Q-004, Q-033). The only place this is computed.
 */
export async function availableSeatsMap(db: Db, cycleId: string, offeringIds?: string[]): Promise<Map<string, number>> {
  const cycle = await db.enrollmentCycle.findUnique({ where: { id: cycleId } });
  if (!cycle) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  const offerings = await db.offering.findMany({
    where: { academicPeriod: cycle.academicPeriod, ...(offeringIds ? { id: { in: offeringIds } } : {}) },
    select: { id: true, seatCapacity: true },
  });
  const earlier = await db.enrollmentCycle.findMany({
    where: { academicPeriod: cycle.academicPeriod, cycleNumber: { lt: cycle.cycleNumber }, status: "results_published" },
    select: { id: true },
  });
  const grouped = earlier.length
    ? await db.application.groupBy({
        by: ["offeringId"],
        where: { cycleId: { in: earlier.map((c) => c.id) }, status: "enrolled", offeringId: { in: offerings.map((o) => o.id) } },
        _count: { _all: true },
      })
    : [];
  const enrolled = new Map(grouped.map((g) => [g.offeringId, g._count._all]));
  return new Map(offerings.map((o) => [o.id, Math.max(0, o.seatCapacity - (enrolled.get(o.id) ?? 0))]));
}

export async function availableSeats(db: Db, args: { offeringId: string; cycleId: string }): Promise<number> {
  const map = await availableSeatsMap(db, args.cycleId, [args.offeringId]);
  const seats = map.get(args.offeringId);
  if (seats === undefined) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  return seats;
}
