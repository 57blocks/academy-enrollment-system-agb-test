import { Prisma } from "@prisma/client";
import { AppError, COPY, assertTransition } from "@enrollment/shared";
import { recordAudit } from "../audit/audit.service";
import { lockCycle } from "../cycles/cycles.service";
import { prisma, transaction } from "../platform/db";
import { lockForRunStart } from "../platform/edit-lock";
import type { AllocApplicant, AllocOffering, AllocationResult } from "./decision-engine";
import { availableSeatsMap } from "./seats";

export const RUN_TIMEOUT_MS = 10 * 60_000;

export interface RunOptions {
  allocate: (input: { offerings: AllocOffering[]; applicants: AllocApplicant[] }) => AllocationResult[];
  decisionJobDelayMs: number;
  /** Where the raw cause of a failed run goes: the log, never the API response. */
  log?: { error: (obj: object, msg?: string) => void };
}

export const runBody = (r: { id: string; cycleId: string; status: string; startedAt: Date; completedAt: Date | null; failureMessage: string | null }) => ({
  id: r.id,
  cycleId: r.cycleId,
  status: r.status,
  startedAt: r.startedAt.toISOString(),
  completedAt: r.completedAt?.toISOString() ?? null,
  failureMessage: r.failureMessage,
});

const alreadyProcessing = () => new AppError(409, "DECISION_ALREADY_PROCESSING", COPY.alreadyProcessing);

/** Applicants of a cycle whose academic data is missing or incomplete (Q-001, Q-007). */
export async function unresolvedApplicants(db: Pick<typeof prisma, "application">, cycleId: string) {
  const apps = await db.application.findMany({
    where: { cycleId, status: "submitted" },
    include: { student: { include: { academicProfile: true } } },
  });
  const seen = new Map<string, string>();
  for (const a of apps) {
    const p = a.student.academicProfile;
    if (!p || p.reviewStatus !== "complete" || p.completedCredits === null || p.gradeAverage === null) seen.set(a.studentId, a.student.name);
  }
  return [...seen].map(([studentId, name]) => ({ studentId, name })).sort((a, b) => a.studentId.localeCompare(b.studentId));
}

export async function readiness(cycleId: string) {
  const cycle = await prisma.enrollmentCycle.findUnique({ where: { id: cycleId } });
  if (!cycle) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  const unresolved = await unresolvedApplicants(prisma, cycleId);
  const processing = await prisma.decisionRun.count({ where: { status: "processing" } });
  return { cycleId, canRun: cycle.status === "closed" && unresolved.length === 0 && processing === 0, unresolvedApplicants: unresolved };
}

export async function getRun(id: string) {
  const run = await prisma.decisionRun.findUnique({ where: { id } });
  if (!run) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  return runBody(run);
}

/** POST /api/cycles/:id/decision-runs — validates, creates the run, takes the lock, answers 202 and runs the job in-process (DEC-008). */
export async function startRun(actorId: string, cycleId: string, options: RunOptions) {
  let run;
  try {
    run = await transaction(async (tx) => {
      await lockForRunStart(tx);
      const cycle = await lockCycle(tx, cycleId);
      if (cycle.status === "results_published") throw new AppError(409, "RESULTS_LOCKED", COPY.resultsLocked);
      if ((await tx.decisionRun.count({ where: { status: "processing" } })) > 0 || (await tx.editLock.count()) > 0) throw alreadyProcessing();
      if (cycle.status !== "closed") throw new AppError(409, "CYCLE_NOT_CLOSED", "Close applications before running the decision.");
      if ((await unresolvedApplicants(tx, cycleId)).length) throw new AppError(409, "UNRESOLVED_ACADEMIC_DATA", COPY.unresolved);

      const previous = await tx.decisionRun.count({ where: { cycleId, status: "completed_unpublished" } });
      assertTransition("cycle", cycle.status, "decision_processing");
      const created = await tx.decisionRun.create({ data: { cycleId, triggeredById: actorId, isRerun: previous > 0 } });
      await tx.enrollmentCycle.update({ where: { id: cycleId }, data: { status: "decision_processing" } });
      await tx.editLock.create({ data: { id: "global", decisionRunId: created.id } });
      await recordAudit(tx, {
        actorUserId: actorId, actionType: previous > 0 ? "decision_rerun" : "decision_run", objectType: "decision_run", objectId: created.id,
        after: { cycleId }, summary: `${previous > 0 ? "Decision rerun" : "Decision run"} started for ${cycle.academicPeriod} cycle ${cycle.cycleNumber}`,
      });
      return created;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw alreadyProcessing();
    throw e;
  }
  const delay = options.decisionJobDelayMs;
  const start = () => void executeRun(run.id, options).catch(() => undefined);
  if (delay > 0) setTimeout(start, delay);
  else setImmediate(start);
  return runBody(run);
}

async function executeRun(runId: string, options: RunOptions): Promise<void> {
  try {
    const run = await prisma.decisionRun.findUniqueOrThrow({ where: { id: runId } });
    if (run.status !== "processing") return;
    const cycleId = run.cycleId;
    const apps = await prisma.application.findMany({
      where: { cycleId, status: "submitted" },
      include: { student: { include: { academicProfile: { include: { completedDisciplines: true } } } }, offering: { include: { discipline: { include: { prerequisites: true } } } } },
    });
    const seats = await availableSeatsMap(prisma, cycleId);
    // What this run allocates against, kept with the run: a capacity edit after the run must not change what its results show.
    const cycleRow = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: cycleId } });
    const periodOfferings = await prisma.offering.findMany({ where: { academicPeriod: cycleRow.academicPeriod }, select: { id: true, seatCapacity: true } });
    const seatSnapshot: Prisma.InputJsonObject = Object.fromEntries(
      periodOfferings.map((o) => [o.id, { seatCapacity: o.seatCapacity, availableSeats: seats.get(o.id) ?? 0 }]),
    );
    const offerings = new Map<string, AllocOffering>();
    const applicants: AllocApplicant[] = [];
    const snapshots = new Map<string, { credits: number; grade: number }>();
    for (const a of apps) {
      const profile = a.student.academicProfile;
      if (!profile || profile.completedCredits === null || profile.gradeAverage === null) throw new Error(`Academic data of ${a.studentId} is incomplete.`);
      offerings.set(a.offeringId, {
        offeringId: a.offeringId,
        availableSeats: seats.get(a.offeringId) ?? 0,
        prerequisiteIds: a.offering.discipline.prerequisites.map((p) => p.prerequisiteId),
      });
      const grade = Number(profile.gradeAverage);
      snapshots.set(a.id, { credits: profile.completedCredits, grade });
      applicants.push({
        applicationId: a.id, studentId: a.studentId, offeringId: a.offeringId, submittedAt: a.submittedAt,
        completedCredits: profile.completedCredits, gradeAverage: grade, completedDisciplineIds: profile.completedDisciplines.map((d) => d.disciplineId),
      });
    }
    const results = options.allocate({ offerings: [...offerings.values()], applicants });

    await transaction(async (tx) => {
      const claimed = await tx.decisionRun.updateMany({ where: { id: runId, status: "processing" }, data: { status: "completed_unpublished", completedAt: new Date(), seatSnapshot } });
      if (claimed.count === 0) return; // the watchdog already failed this run
      const previous = await tx.decisionRun.findMany({ where: { cycleId, status: "completed_unpublished", id: { not: runId } } });
      for (const p of previous) {
        assertTransition("run", p.status, "overwritten");
        await tx.enrollmentResult.deleteMany({ where: { decisionRunId: p.id } });
        await tx.decisionRun.update({ where: { id: p.id }, data: { status: "overwritten" } });
      }
      await tx.enrollmentResult.createMany({
        data: results.map((r) => ({
          decisionRunId: runId, applicationId: r.applicationId, studentId: r.studentId, offeringId: r.offeringId,
          decision: r.decision, reason: r.reason, rankPosition: r.rankPosition,
          priorityCompletedCredits: snapshots.get(r.applicationId)!.credits, priorityGradeAverage: snapshots.get(r.applicationId)!.grade,
        })),
      });
      const cycle = await tx.enrollmentCycle.findUniqueOrThrow({ where: { id: cycleId } });
      if (cycle.status === "decision_processing") {
        assertTransition("cycle", cycle.status, "closed"); // Q-008
        await tx.enrollmentCycle.update({ where: { id: cycleId }, data: { status: "closed" } });
      }
      await tx.editLock.deleteMany({ where: { decisionRunId: runId } });
    });
  } catch (e) {
    // The cause (driver text, file paths, code excerpts) stays in the log; the run keeps the plain PRD sentence.
    options.log?.error({ err: e, runId }, "decision run failed");
    await failRun(runId, COPY.runFailed);
  }
}

/** Run → failed; cycle back to Closed; lock released; earlier unpublished results stay (Q-018). */
export async function failRun(runId: string, message: string): Promise<void> {
  await transaction(async (tx) => {
    const run = await tx.decisionRun.findUnique({ where: { id: runId } });
    if (!run) return;
    const changed = await tx.decisionRun.updateMany({ where: { id: runId, status: "processing" }, data: { status: "failed", completedAt: new Date(), failureMessage: message.slice(0, 500) } });
    if (changed.count > 0) {
      await tx.enrollmentCycle.updateMany({ where: { id: run.cycleId, status: "decision_processing" }, data: { status: "closed" } });
    }
    await tx.editLock.deleteMany({ where: { decisionRunId: runId } });
  });
}

/** Fails runs still processing after 10 minutes (every minute and at startup, CON-002). `now` is injectable. */
export async function runDecisionWatchdog(now: Date = new Date()): Promise<void> {
  const stale = await prisma.decisionRun.findMany({ where: { status: "processing", startedAt: { lte: new Date(now.getTime() - RUN_TIMEOUT_MS) } } });
  for (const run of stale) await failRun(run.id, "The decision run did not complete within 10 minutes.");
}
