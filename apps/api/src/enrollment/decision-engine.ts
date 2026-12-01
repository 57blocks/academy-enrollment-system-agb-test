/**
 * INV-001: eligibility, ranking and seat allocation live here and nowhere else. Pure and synchronous.
 * Eligible = every direct prerequisite of the offering's discipline is among the applicant's completed disciplines (Q-012).
 * Ranking: completed credits desc, grade average desc, submittedAt asc, student id asc.
 */
export interface AllocOffering {
  offeringId: string;
  availableSeats: number;
  prerequisiteIds: string[];
}
export interface AllocApplicant {
  applicationId: string;
  studentId: string;
  offeringId: string;
  submittedAt: Date;
  completedCredits: number;
  gradeAverage: number;
  completedDisciplineIds: string[];
}
export interface AllocationResult {
  applicationId: string;
  studentId: string;
  offeringId: string;
  decision: "enrolled" | "rejected";
  reason: "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low";
  rankPosition: number | null;
}

const byPriority = (a: AllocApplicant, b: AllocApplicant): number =>
  b.completedCredits - a.completedCredits ||
  b.gradeAverage - a.gradeAverage ||
  a.submittedAt.getTime() - b.submittedAt.getTime() ||
  (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0) ||
  (a.applicationId < b.applicationId ? -1 : a.applicationId > b.applicationId ? 1 : 0);

export function allocate(input: { offerings: AllocOffering[]; applicants: AllocApplicant[] }): AllocationResult[] {
  const offerings = new Map(input.offerings.map((o) => [o.offeringId, o]));
  const byOffering = new Map<string, AllocApplicant[]>();
  for (const a of input.applicants) {
    const list = byOffering.get(a.offeringId);
    if (list) list.push(a);
    else byOffering.set(a.offeringId, [a]);
  }
  const results: AllocationResult[] = [];
  for (const [offeringId, applicants] of byOffering) {
    const offering = offerings.get(offeringId) ?? { offeringId, availableSeats: 0, prerequisiteIds: [] };
    const eligible: AllocApplicant[] = [];
    for (const a of applicants) {
      const done = new Set(a.completedDisciplineIds);
      if (offering.prerequisiteIds.every((p) => done.has(p))) eligible.push(a);
      else results.push({ applicationId: a.applicationId, studentId: a.studentId, offeringId, decision: "rejected", reason: "prerequisite_not_completed", rankPosition: null });
    }
    eligible.sort(byPriority).forEach((a, i) => {
      const enrolled = i < offering.availableSeats;
      results.push({
        applicationId: a.applicationId, studentId: a.studentId, offeringId,
        decision: enrolled ? "enrolled" : "rejected",
        reason: enrolled ? "enrolled" : "no_seats_rank_too_low",
        rankPosition: i + 1,
      });
    });
  }
  return results;
}
