/**
 * Contract for packages/shared/src/state-machines.ts (INV-002, DEC-018):
 *   transitions: { cycle, application, run, profile } — each a Record<Status, readonly Status[]> (allowed next states)
 *   assertTransition(machine, from, to): void — throws unless `to` is in transitions[machine][from]
 * Only stored statuses are tables: `decision_pending` is derived for display by effectiveStatus() (DEC-018).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { assertTransition, effectiveStatus, transitions } from "./state-machines";

const STATUSES = {
  cycle: ["draft_setup", "open_for_applications", "closed", "decision_processing", "results_published"],
  application: ["submitted", "canceled", "enrolled", "rejected"],
  run: ["processing", "completed_unpublished", "failed", "overwritten", "published"],
  profile: ["complete", "needs_secretary_review"],
} as const;
type Machine = keyof typeof STATUSES;
const machines = Object.keys(STATUSES) as Machine[];

const allowed = (m: Machine, from: string, to: string): boolean =>
  ((transitions as Record<string, Record<string, readonly string[]>>)[m][from] ?? []).includes(to);
const attempt = (m: Machine, from: string, to: string): boolean => {
  try {
    assertTransition(m, from as never, to as never);
    return true;
  } catch {
    return false;
  }
};

describe("state machines", () => {
  it("AT-080 every machine has a table row for exactly its stored statuses", () => {
    for (const m of machines) expect(Object.keys(transitions[m]).sort()).toEqual([...STATUSES[m]].sort());
  });

  it("AT-080 the PRD spine is allowed and the PRD's forbidden moves throw", () => {
    const must: [Machine, string, string][] = [
      ["cycle", "draft_setup", "open_for_applications"],
      ["cycle", "open_for_applications", "closed"],
      ["cycle", "closed", "decision_processing"],
      ["cycle", "decision_processing", "closed"], // Q-008: the cycle returns to Closed
      ["cycle", "closed", "results_published"],
      ["application", "submitted", "canceled"],
      ["application", "submitted", "enrolled"],
      ["application", "submitted", "rejected"],
      ["run", "processing", "completed_unpublished"],
      ["run", "processing", "failed"],
      ["run", "completed_unpublished", "overwritten"],
      ["run", "completed_unpublished", "published"],
      ["profile", "needs_secretary_review", "complete"],
      ["profile", "complete", "needs_secretary_review"],
    ];
    for (const [m, from, to] of must) expect(attempt(m, from, to), `${m}: ${from} → ${to}`).toBe(true);
    const mustNot: [Machine, string, string][] = [
      ["cycle", "results_published", "closed"],
      ["cycle", "results_published", "open_for_applications"],
      ["cycle", "open_for_applications", "draft_setup"],
      ["cycle", "draft_setup", "results_published"],
      ["application", "canceled", "submitted"],
      ["application", "enrolled", "submitted"],
      ["application", "rejected", "enrolled"],
      ["run", "published", "processing"],
      ["run", "failed", "completed_unpublished"],
      ["run", "overwritten", "completed_unpublished"],
    ];
    for (const [m, from, to] of mustNot) expect(attempt(m, from, to), `${m}: ${from} → ${to}`).toBe(false);
  });

  it("AT-080 property: assertTransition accepts a pair if and only if the table lists it (any status pair, any machine)", () => {
    fc.assert(
      fc.property(fc.constantFrom(...machines), fc.nat(), fc.nat(), (m, i, j) => {
        const list = STATUSES[m];
        const from = list[i % list.length];
        const to = list[j % list.length];
        return attempt(m, from, to) === allowed(m, from, to);
      }),
      { numRuns: 500 },
    );
  });

  it("AT-080 property: random action sequences only ever follow table transitions, and terminal states stay terminal", () => {
    fc.assert(
      fc.property(fc.constantFrom(...machines), fc.array(fc.nat(), { minLength: 1, maxLength: 40 }), (m, picks) => {
        const list = STATUSES[m];
        let state: string = list[0];
        const visited: string[] = [state];
        for (const p of picks) {
          const target = list[p % list.length];
          if (attempt(m, state, target)) {
            if (!allowed(m, state, target)) return false; // accepted a move the table does not contain
            state = target;
          } else if (allowed(m, state, target)) {
            return false; // refused a move the table contains
          }
          visited.push(state);
        }
        // a status with an empty row is terminal: once reached the walk never leaves it
        const firstTerminal = visited.findIndex((s) => (transitions[m] as Record<string, readonly string[]>)[s].length === 0);
        return firstTerminal === -1 || visited.slice(firstTerminal).every((s) => s === visited[firstTerminal]);
      }),
      { numRuns: 300 },
    );
  });

  it("AT-080 a published cycle and a published run are terminal", () => {
    expect(transitions.cycle.results_published).toEqual([]);
    expect(transitions.run.published).toEqual([]);
    expect(transitions.run.overwritten).toEqual([]);
    expect(transitions.application.enrolled).toEqual([]);
    expect(transitions.application.rejected).toEqual([]);
    expect(transitions.application.canceled).toEqual([]);
  });
});

describe("effectiveStatus (DEC-018)", () => {
  it("AT-074 a submitted application shows decision_pending only while its cycle is closed or processing", () => {
    expect(effectiveStatus("submitted", "closed")).toBe("decision_pending");
    expect(effectiveStatus("submitted", "decision_processing")).toBe("decision_pending");
    expect(effectiveStatus("submitted", "open_for_applications")).toBe("submitted");
    expect(effectiveStatus("submitted", "results_published")).toBe("submitted");
  });

  it("AT-074 canceled, enrolled and rejected applications keep their own status in every cycle state", () => {
    for (const cycle of ["open_for_applications", "closed", "decision_processing", "results_published"] as const) {
      expect(effectiveStatus("canceled", cycle)).toBe("canceled");
      expect(effectiveStatus("enrolled", cycle)).toBe("enrolled");
      expect(effectiveStatus("rejected", cycle)).toBe("rejected");
    }
  });
});
