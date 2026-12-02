import { AppError, COPY, assertTransition } from "@enrollment/shared";
import { recordAudit } from "../audit/audit.service";
import { lockCycle } from "../cycles/cycles.service";
import { prisma, transaction, type Tx } from "../platform/db";
import { allocate } from "./decision-engine";
import { runBody } from "./decision.service";
import { availableSeatsMap } from "./seats";

export async function cycleResults(cycleId: string) {
  const cycle = await prisma.enrollmentCycle.findUnique({ where: { id: cycleId } });
  if (!cycle) throw new AppError(404, "NOT_FOUND", COPY.notFound);
  const latest = await prisma.decisionRun.findFirst({ where: { cycleId }, orderBy: [{ startedAt: "desc" }, { id: "desc" }] });
  const shown = await prisma.decisionRun.findFirst({ where: { cycleId, status: { in: ["completed_unpublished", "published"] } }, orderBy: [{ startedAt: "desc" }, { id: "desc" }] });
  const results = shown
    ? await prisma.enrollmentResult.findMany({ where: { decisionRunId: shown.id }, include: { application: { include: { student: true } } } })
    : [];
  const seats = await availableSeatsMap(prisma, cycleId);
  const offerings = await prisma.offering.findMany({
    where: { academicPeriod: cycle.academicPeriod },
    include: { discipline: true },
    orderBy: [{ discipline: { codeKey: "asc" } }, { sectionCode: "asc" }],
  });
  // Seat figures are the ones the shown run allocated against; offerings the run did not see (created later) show the live values.
  const snapshot = (shown?.seatSnapshot ?? {}) as Record<string, { seatCapacity: number; availableSeats: number }>;
  const rank = (a: number | null, b: number | null) => (a ?? Infinity) - (b ?? Infinity);
  return {
    cycleId,
    cycleStatus: cycle.status,
    // Once published, the run that counts is the published one: an earlier failed rerun is history, not the status.
    latestRun: cycle.status === "results_published" && shown ? runBody(shown) : latest ? runBody(latest) : null,
    /** Status of the run whose results are listed below (a failed rerun leaves the earlier results in place, Q-018). */
    resultsRunStatus: shown ? (shown.status as "completed_unpublished" | "published") : null,
    offerings: offerings.map((o) => {
      const mine = results.filter((r) => r.offeringId === o.id);
      const enrolled = mine.filter((r) => r.decision === "enrolled").sort((a, b) => rank(a.rankPosition, b.rankPosition));
      const availableSeats = snapshot[o.id]?.availableSeats ?? seats.get(o.id) ?? 0;
      return {
        offeringId: o.id,
        disciplineCode: o.discipline.code,
        sectionCode: o.sectionCode,
        seatCapacity: snapshot[o.id]?.seatCapacity ?? o.seatCapacity,
        availableSeats,
        remainingSeats: Math.max(0, availableSeats - enrolled.length),
        enrolled: enrolled.map((r) => ({
          applicationId: r.applicationId, studentId: r.studentId, name: r.application.student.name, rankPosition: r.rankPosition ?? 0,
          completedCredits: r.priorityCompletedCredits, gradeAverage: Number(r.priorityGradeAverage), submittedAt: r.application.submittedAt.toISOString(),
        })),
        rejected: mine
          .filter((r) => r.decision === "rejected")
          .sort((a, b) => rank(a.rankPosition, b.rankPosition) || a.studentId.localeCompare(b.studentId))
          .map((r) => ({ applicationId: r.applicationId, studentId: r.studentId, name: r.application.student.name, rankPosition: r.rankPosition, reason: r.reason })),
      };
    }),
  };
}

type SeatSnapshot = Record<string, { seatCapacity: number; availableSeats: number }>;

/**
 * Setup and profile edits stay allowed between a completed run and publication (a rerun fixes them), so publishing
 * must refuse results whose inputs moved since the run: seat figures (capacity or earlier published enrolments)
 * and the credits / grade average each result was ranked on. The secretary reruns the decision instead.
 */
async function assertInputsUnchanged(tx: Tx, cycleId: string, rawSnapshot: unknown, results: { applicationId: string; studentId: string; priorityCompletedCredits: number; priorityGradeAverage: unknown; decision: string; reason: string; rankPosition: number | null }[]) {
  const stale = () => new AppError(409, "RESULTS_STALE", "Setup or student data changed after the decision ran. Run the decision again before publishing results.");
  const snapshot = (rawSnapshot ?? {}) as SeatSnapshot;
  const seats = await availableSeatsMap(tx, cycleId);
  for (const [offeringId, s] of Object.entries(snapshot)) {
    if ((seats.get(offeringId) ?? 0) !== s.availableSeats) throw stale();
  }
  const profiles = await tx.academicProfile.findMany({
    where: { studentId: { in: [...new Set(results.map((r) => r.studentId))] } },
    include: { completedDisciplines: true },
  });
  const byStudent = new Map(profiles.map((p) => [p.studentId, p]));
  for (const r of results) {
    const p = byStudent.get(r.studentId);
    if (!p || p.completedCredits !== r.priorityCompletedCredits || Number(p.gradeAverage) !== Number(r.priorityGradeAverage)) throw stale();
  }

  // Completed disciplines and prerequisites also decide eligibility: re-run the pure allocation on current data and
  // require the same outcome and reason for every application (INV-001 keeps the rules in decision-engine only).
  const apps = await tx.application.findMany({
    where: { id: { in: results.map((r) => r.applicationId) } },
    include: { offering: { include: { discipline: { include: { prerequisites: true } } } } },
  });
  const offerings = new Map<string, { offeringId: string; availableSeats: number; prerequisiteIds: string[] }>();
  for (const a of apps) {
    offerings.set(a.offeringId, {
      offeringId: a.offeringId,
      availableSeats: seats.get(a.offeringId) ?? 0,
      prerequisiteIds: a.offering.discipline.prerequisites.map((x) => x.prerequisiteId),
    });
  }
  const current = allocate({
    offerings: [...offerings.values()],
    applicants: apps.map((a) => ({
      applicationId: a.id, studentId: a.studentId, offeringId: a.offeringId, submittedAt: a.submittedAt,
      completedCredits: byStudent.get(a.studentId)?.completedCredits ?? 0,
      gradeAverage: Number(byStudent.get(a.studentId)?.gradeAverage ?? 0),
      completedDisciplineIds: (byStudent.get(a.studentId)?.completedDisciplines ?? []).map((d) => d.disciplineId),
    })),
  });
  const now = new Map(current.map((c) => [c.applicationId, c]));
  if (apps.length !== results.length) throw stale();
  for (const r of results) {
    const c = now.get(r.applicationId);
    if (!c || c.decision !== r.decision || c.reason !== r.reason || c.rankPosition !== r.rankPosition) throw stale();
  }
}

/** POST /api/cycles/:id/publication — final and locked (Q-024). */
export async function publish(actorId: string, cycleId: string) {
  return transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId);
    if (cycle.status === "results_published") throw new AppError(409, "RESULTS_LOCKED", COPY.resultsLocked);
    if (cycle.status === "decision_processing") throw new AppError(409, "DECISION_ALREADY_PROCESSING", COPY.alreadyProcessing);
    if (cycle.status !== "closed") throw new AppError(409, "CYCLE_NOT_CLOSED", "Close applications before publishing results.");
    const run = await tx.decisionRun.findFirst({ where: { cycleId, status: "completed_unpublished" }, orderBy: [{ startedAt: "desc" }, { id: "desc" }] });
    if (!run) throw new AppError(409, "NO_COMPLETED_RUN", "Run the decision before publishing results.");

    const results = await tx.enrollmentResult.findMany({ where: { decisionRunId: run.id } });
    await assertInputsUnchanged(tx, cycleId, run.seatSnapshot, results);
    const publishedAt = new Date();
    const groups = new Map<string, { status: "enrolled" | "rejected"; reason: (typeof results)[number]["reason"]; ids: string[] }>();
    for (const r of results) {
      const status = r.decision === "enrolled" ? "enrolled" : "rejected";
      assertTransition("application", "submitted", status);
      const key = `${status}/${r.reason}`;
      (groups.get(key) ?? groups.set(key, { status, reason: r.reason, ids: [] }).get(key)!).ids.push(r.applicationId);
    }
    for (const g of groups.values()) await tx.application.updateMany({ where: { id: { in: g.ids }, status: "submitted" }, data: { status: g.status, reason: g.reason } });
    await tx.enrollmentResult.updateMany({ where: { decisionRunId: run.id }, data: { publishedAt } });
    assertTransition("run", run.status, "published");
    await tx.decisionRun.update({ where: { id: run.id }, data: { status: "published" } });
    assertTransition("cycle", cycle.status, "results_published");
    await tx.enrollmentCycle.update({ where: { id: cycleId }, data: { status: "results_published" } });
    await recordAudit(tx, {
      actorUserId: actorId, actionType: "results_published", objectType: "cycle", objectId: cycleId,
      before: "closed", after: "results_published", summary: `Results published for ${cycle.academicPeriod} cycle ${cycle.cycleNumber}`,
    });
    return { cycleId, status: "results_published" as const, publishedAt: publishedAt.toISOString() };
  });
}
