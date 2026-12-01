/**
 * Contract for allocate() in decision-engine.ts (INV-001) — the ONLY place eligibility, ranking and seat
 * allocation live. Pure and synchronous:
 *
 *   allocate({ offerings, applicants }) → AllocationResult[]
 *     offerings : { offeringId, availableSeats, prerequisiteIds: string[] }[]     (seats already net of earlier cycles, INV-004)
 *     applicants: { applicationId, studentId, offeringId, submittedAt: Date, completedCredits, gradeAverage,
 *                   completedDisciplineIds: string[] }[]
 *     result    : { applicationId, studentId, offeringId, decision: "enrolled" | "rejected",
 *                   reason: "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low", rankPosition: number | null }
 *
 * Eligible = every direct prerequisite is among completedDisciplineIds (Q-012). Ranking among the eligible:
 * completed credits desc, grade average desc, submittedAt asc, student id asc; rank 1.. . The first
 * `availableSeats` are enrolled, the rest rejected no_seats_rank_too_low (still ranked). Ineligible applicants
 * are rejected prerequisite_not_completed with rankPosition null. One result per applicant.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { allocate } from "./decision-engine";

type Applicant = Parameters<typeof allocate>[0]["applicants"][number];
type Offering = Parameters<typeof allocate>[0]["offerings"][number];

const t0 = new Date("2026-03-01T10:00:00.000Z");
let seq = 0;
const applicant = (o: Partial<Applicant> & Pick<Applicant, "studentId">): Applicant => ({
  applicationId: `app-${++seq}`,
  offeringId: "off-1",
  submittedAt: t0,
  completedCredits: 100,
  gradeAverage: 8,
  completedDisciplineIds: [],
  ...o,
});
const offering = (o: Partial<Offering> = {}): Offering => ({ offeringId: "off-1", availableSeats: 1, prerequisiteIds: [], ...o });
const byStudent = (results: ReturnType<typeof allocate>) => Object.fromEntries(results.map((r) => [r.studentId, r]));

describe("allocate()", () => {
  it("AT-035 two eligible applicants for one seat, 110 vs 90 credits → the 110-credit applicant is enrolled rank 1, the other rejected no_seats_rank_too_low rank 2", () => {
    const res = byStudent(allocate({
      offerings: [offering({ availableSeats: 1 })],
      applicants: [applicant({ studentId: "S002", completedCredits: 90 }), applicant({ studentId: "S001", completedCredits: 110 })],
    }));
    expect(res.S001).toMatchObject({ decision: "enrolled", reason: "enrolled", rankPosition: 1 });
    expect(res.S002).toMatchObject({ decision: "rejected", reason: "no_seats_rank_too_low", rankPosition: 2 });
  });

  it("AT-036 tie-breakers: equal credits → higher grade first; equal credits and grade → earlier submittedAt first (1 ms apart); equal timestamp → lower student id first", () => {
    const rank = (applicants: Applicant[]) => allocate({ offerings: [offering({ availableSeats: 1 })], applicants }).find((r) => r.rankPosition === 1)!.studentId;
    // grade
    expect(rank([applicant({ studentId: "S001", gradeAverage: 7.99 }), applicant({ studentId: "S002", gradeAverage: 8 })])).toBe("S002");
    // timestamp, 1 ms apart in both directions
    const early = new Date(t0.getTime());
    const late = new Date(t0.getTime() + 1);
    expect(rank([applicant({ studentId: "S001", submittedAt: late }), applicant({ studentId: "S002", submittedAt: early })])).toBe("S002");
    expect(rank([applicant({ studentId: "S002", submittedAt: late }), applicant({ studentId: "S001", submittedAt: early })])).toBe("S001");
    // student id, identical everything else, whatever the input order
    expect(rank([applicant({ studentId: "S002" }), applicant({ studentId: "S001" })])).toBe("S001");
    expect(rank([applicant({ studentId: "S001" }), applicant({ studentId: "S002" })])).toBe("S001");
    // credits outrank a better grade and an earlier timestamp (boundary: 1 credit)
    expect(rank([applicant({ studentId: "S001", completedCredits: 100, gradeAverage: 10, submittedAt: early }), applicant({ studentId: "S002", completedCredits: 101, gradeAverage: 0, submittedAt: late })])).toBe("S002");
  });

  it("AT-042 an applicant missing one direct prerequisite → rejected prerequisite_not_completed with rankPosition null, even with the highest credits", () => {
    const res = byStudent(allocate({
      offerings: [offering({ availableSeats: 2, prerequisiteIds: ["MATH", "CS"] })],
      applicants: [
        applicant({ studentId: "S001", completedCredits: 999, gradeAverage: 10, completedDisciplineIds: ["MATH"] }), // missing CS
        applicant({ studentId: "S002", completedCredits: 10, gradeAverage: 1, completedDisciplineIds: ["MATH", "CS", "EXTRA"] }),
      ],
    }));
    expect(res.S001).toMatchObject({ decision: "rejected", reason: "prerequisite_not_completed", rankPosition: null });
    expect(res.S002).toMatchObject({ decision: "enrolled", reason: "enrolled", rankPosition: 1 });
  });

  it("AT-043 allocate() on generated 5,000 applications / 100 offerings / 1,000 students: median of 3 single-threaded runs, executed alone, under 5 s", () => {
    const offerings: Offering[] = Array.from({ length: 100 }, (_, i) => offering({ offeringId: `off-${i}`, availableSeats: 25, prerequisiteIds: i % 3 === 0 ? ["P1"] : [] }));
    const applicants: Applicant[] = [];
    for (let i = 0; i < 5000; i++) {
      const s = i % 1000;
      applicants.push(applicant({
        studentId: `S${String(s).padStart(4, "0")}`,
        offeringId: `off-${(i * 7 + s) % 100}`,
        completedCredits: (s * 37) % 160,
        gradeAverage: ((s * 13) % 1001) / 100,
        submittedAt: new Date(t0.getTime() + (i % 3000)),
        completedDisciplineIds: s % 4 === 0 ? [] : ["P1"],
      }));
    }
    const times: number[] = [];
    let results = allocate({ offerings, applicants });
    for (let i = 0; i < 3; i++) {
      const started = performance.now();
      results = allocate({ offerings, applicants });
      times.push(performance.now() - started);
    }
    const median = [...times].sort((a, b) => a - b)[1];
    console.info(`AT-043 allocate(): 5000 apps / 100 offerings / 1000 students, runs ms=${times.map((t) => t.toFixed(0)).join(",")} median=${median.toFixed(0)}ms (single thread, alone)`);
    expect(results).toHaveLength(5000);
    expect(median).toBeLessThan(5000);
  });

  it("AT-044 property: every applicant gets exactly one result; enrolled per offering ≤ availableSeats; output identical under any input order", () => {
    const studentArb = fc.integer({ min: 1, max: 40 }).map((n) => `S${String(n).padStart(3, "0")}`);
    const applicantArb = fc.record({
      studentId: studentArb,
      offeringIdx: fc.integer({ min: 0, max: 3 }),
      completedCredits: fc.integer({ min: 0, max: 5 }),
      gradeAverage: fc.integer({ min: 0, max: 3 }).map((g) => g * 2.5),
      submittedMs: fc.integer({ min: 0, max: 3 }),
      has: fc.subarray(["P1", "P2"]),
    });
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 4, maxLength: 4 }),
        fc.array(applicantArb, { minLength: 0, maxLength: 60 }),
        fc.integer(),
        (seats, raw, seed) => {
          const offerings = seats.map((s, i) => offering({ offeringId: `off-${i}`, availableSeats: s, prerequisiteIds: i === 1 ? ["P1"] : i === 2 ? ["P1", "P2"] : [] }));
          // one application per (student, offering): the input the real system can produce
          const seen = new Set<string>();
          const applicants: Applicant[] = [];
          raw.forEach((a, i) => {
            const key = `${a.studentId}/${a.offeringIdx}`;
            if (seen.has(key)) return;
            seen.add(key);
            applicants.push(applicant({
              applicationId: `a-${i}`, studentId: a.studentId, offeringId: `off-${a.offeringIdx}`, completedCredits: a.completedCredits,
              gradeAverage: a.gradeAverage, submittedAt: new Date(t0.getTime() + a.submittedMs), completedDisciplineIds: a.has,
            }));
          });
          const results = allocate({ offerings, applicants });
          if (results.length !== applicants.length) return false;
          if (new Set(results.map((r) => r.applicationId)).size !== applicants.length) return false;
          for (const o of offerings) {
            if (results.filter((r) => r.offeringId === o.offeringId && r.decision === "enrolled").length > o.availableSeats) return false;
          }
          for (const r of results) {
            if ((r.reason === "prerequisite_not_completed") !== (r.rankPosition === null)) return false;
            if (r.decision === "enrolled" !== (r.reason === "enrolled")) return false;
          }
          // order independence: a deterministic shuffle of the input gives the same decisions
          const shuffled = [...applicants].sort((x, y) => ((x.applicationId.length * 31 + seed) ^ y.applicationId.charCodeAt(2)) % 3 - 1);
          const again = allocate({ offerings: [...offerings].reverse(), applicants: shuffled });
          const norm = (rs: typeof results) => [...rs].sort((a, b) => a.applicationId.localeCompare(b.applicationId));
          return JSON.stringify(norm(again)) === JSON.stringify(norm(results));
        },
      ),
      { numRuns: 200 },
    );
  });
});
