/** Transition tables for every status in the system (INV-002). No code writes a `status` column without assertTransition. */
import { AppError } from "./errors";

export const CYCLE_STATUSES = ["draft_setup", "open_for_applications", "closed", "decision_processing", "results_published"] as const;
export const APPLICATION_STATUSES = ["submitted", "canceled", "enrolled", "rejected"] as const;
export const RUN_STATUSES = ["processing", "completed_unpublished", "failed", "overwritten", "published"] as const;
export const PROFILE_STATUSES = ["complete", "needs_secretary_review"] as const;

export type CycleStatus = (typeof CYCLE_STATUSES)[number];
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export type RunStatus = (typeof RUN_STATUSES)[number];
export type ProfileStatus = (typeof PROFILE_STATUSES)[number];
/** What students see: `decision_pending` is derived, never stored (DEC-018). */
export type DisplayApplicationStatus = ApplicationStatus | "decision_pending";

export const transitions = {
  cycle: {
    draft_setup: ["open_for_applications"],
    open_for_applications: ["closed"],
    closed: ["decision_processing", "results_published"], // Q-008: a run returns the cycle to closed
    decision_processing: ["closed"],
    results_published: [],
  },
  application: {
    submitted: ["canceled", "enrolled", "rejected"],
    canceled: [],
    enrolled: [],
    rejected: [],
  },
  run: {
    processing: ["completed_unpublished", "failed"],
    completed_unpublished: ["overwritten", "published"],
    failed: [],
    overwritten: [],
    published: [],
  },
  profile: {
    complete: ["needs_secretary_review"],
    needs_secretary_review: ["complete"],
  },
} as const satisfies {
  cycle: Record<CycleStatus, readonly CycleStatus[]>;
  application: Record<ApplicationStatus, readonly ApplicationStatus[]>;
  run: Record<RunStatus, readonly RunStatus[]>;
  profile: Record<ProfileStatus, readonly ProfileStatus[]>;
};

type Machines = typeof transitions;
export type Machine = keyof Machines;
type StatusOf<M extends Machine> = keyof Machines[M] & string;

/** What users read for a status: never the internal enum name (Q-023: plain copy only). */
const STATUS_LABELS: Record<string, string> = {
  draft_setup: "Draft/Setup",
  open_for_applications: "Open for Applications",
  closed: "Closed",
  decision_processing: "Decision Processing",
  results_published: "Results Published",
  submitted: "Submitted",
  canceled: "Canceled",
  enrolled: "Enrolled",
  rejected: "Rejected",
  processing: "Processing",
  completed_unpublished: "Ready to publish",
  failed: "Failed",
  overwritten: "Overwritten",
  published: "Published",
  complete: "Complete",
  needs_secretary_review: "Needs Secretary review",
};
const label = (status: string) => STATUS_LABELS[status] ?? status.replace(/_/g, " ");
const MACHINE_NOUN: Record<Machine, string> = { cycle: "cycle", application: "application", run: "decision run", profile: "academic profile" };

export function assertTransition<M extends Machine>(machine: M, from: StatusOf<M>, to: StatusOf<M>): void {
  const row = (transitions[machine] as Record<string, readonly string[]>)[from];
  if (!row || !row.includes(to)) {
    throw new AppError(409, "INVALID_TRANSITION", `Cannot change a ${MACHINE_NOUN[machine]} from ${label(from)} to ${label(to)}.`);
  }
}

export function effectiveStatus(applicationStatus: ApplicationStatus, cycleStatus: CycleStatus): DisplayApplicationStatus {
  if (applicationStatus === "submitted" && (cycleStatus === "closed" || cycleStatus === "decision_processing")) return "decision_pending";
  return applicationStatus;
}
