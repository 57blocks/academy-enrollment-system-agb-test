/** pnpm db:volume — adds 3,000 audit entries and 2,000 applications on top of db:fresh; safe to repeat (it replaces its own rows). */
import { PrismaClient } from "@prisma/client";
import { assertDisposable, databaseName, databaseUrl } from "./db-url";

assertDisposable(databaseName(databaseUrl()));
const prisma = new PrismaClient();
const PERIOD = "Volume Load";

try {
  await prisma.auditLogEntry.deleteMany({ where: { objectType: "volume" } });
  await prisma.application.deleteMany({ where: { cycle: { academicPeriod: PERIOD } } });
  await prisma.enrollmentCycle.deleteMany({ where: { academicPeriod: PERIOD } });
  await prisma.offering.deleteMany({ where: { academicPeriod: PERIOD } });

  const disciplines = await prisma.discipline.findMany({ orderBy: { codeKey: "asc" }, take: 55 });
  const cycle = await prisma.enrollmentCycle.create({
    data: { academicPeriod: PERIOD, cycleNumber: 1, status: "results_published", applicationStartAt: new Date(Date.now() - 400 * 86_400_000), applicationEndAt: new Date(Date.now() - 380 * 86_400_000) },
  });
  const offerings: Awaited<ReturnType<typeof prisma.offering.create>>[] = [];
  for (const d of disciplines) offerings.push(await prisma.offering.create({ data: { disciplineId: d.id, academicPeriod: PERIOD, sectionCode: "V", seatCapacity: 5 } }));
  const students = await prisma.user.findMany({ where: { role: "student", accountStatus: "active" }, orderBy: { id: "asc" }, take: 55 });

  const apps = [];
  for (let i = 0; apps.length < 2000; i++) {
    const s = students[i % students.length];
    const o = offerings[Math.floor(i / students.length) % offerings.length];
    apps.push({ studentId: s.id, offeringId: o.id, cycleId: cycle.id, status: "rejected" as const, reason: "no_seats_rank_too_low" as const, submittedAt: new Date(Date.now() - 390 * 86_400_000 + i * 1000) });
  }
  await prisma.application.createMany({ data: apps });

  const base = Date.now() - 200 * 86_400_000;
  await prisma.auditLogEntry.createMany({
    data: Array.from({ length: 3000 }, (_, i) => ({
      actorUserId: "SEC001", actionType: "seat_capacity_changed" as const, objectType: "volume", objectId: offerings[i % offerings.length].id,
      beforeValue: i, afterValue: i + 1, summary: `Volume entry ${i}: seat capacity changed ${i} → ${i + 1}`, timestamp: new Date(base + i * 60_000),
    })),
  });
  console.log(`audit_log_entries: ${await prisma.auditLogEntry.count()}`);
  console.log(`applications: ${await prisma.application.count()}`);
} finally {
  await prisma.$disconnect();
}
