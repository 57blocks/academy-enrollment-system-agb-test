/** One error shape for the whole API (DEC-006): HTTP status + { code, message, fieldErrors? }. */
export interface FieldError {
  field: string;
  message: string;
}
export interface ErrorBody {
  code: string;
  message: string;
  fieldErrors?: FieldError[];
}

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: FieldError[],
  ) {
    super(message);
    this.name = "AppError";
  }
  toBody(): ErrorBody {
    return this.fieldErrors ? { code: this.code, message: this.message, fieldErrors: this.fieldErrors } : { code: this.code, message: this.message };
  }
}

/** User-facing copy from the PRD (INV-006: defined once, used by web and API). */
export const COPY = {
  signInFailed: "Email or password is incorrect.",
  notOpen: "Applications are not open for this cycle.",
  duplicateApplication: "You already have an active application for this offering.",
  alreadyEnrolled: "You are already enrolled in this offering.",
  unresolved: "Resolve all student academic data before running the decision.",
  alreadyProcessing: "Decision processing is already in progress.",
  resultsLocked: "Results are already published and locked.",
  editLocked: "Editing is locked while decision processing is in progress.",
  noOfferings: "Add at least one offering for this period before opening the cycle.",
  previousNotPublished: "The previous cycle must publish results before this cycle can open.",
  disciplineCodeTaken: "A discipline with this code already exists.",
  selfPrerequisite: "A discipline cannot be its own prerequisite.",
  offeringExists: "An offering with this discipline, period, and section already exists.",
  offeringInUse: "This offering already has applications. Only its seat capacity can be changed.",
  cycleNumberTaken: "This cycle number is already used for this academic period.",
  runFailed: "Decision run failed. No results were changed. Run the decision again.",
  noPermission: "You do not have permission to access this page.",
  network: "Connection problem. Check your network and try again.",
  notFound: "Not found.",
  forbidden: "You do not have permission to do that.",
  unauthenticated: "Sign in to continue.",
  unavailable: "The service is temporarily unavailable. Try again.",
  unexpected: "Something went wrong. Try again.",
  requestUnreadable: "The request could not be read.",
  unsupportedCharacters: "Remove unsupported characters.",
  circularPrerequisite: "A discipline cannot require a discipline that already requires it.",
  creditsRequired: "Completed credits are required before running the decision.",
  gradeRequired: "Grade average is required before running the decision.",
} as const;
