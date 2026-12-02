import { useEffect, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "../api/client";
import { retryAfterNetworkError } from "../api/query-client";
import { COPY } from "../copy";
import { landingFor } from "../auth/use-session";
import type { Role } from "../api/services";
import { PAGE_SIZE, clampPage, pageCount } from "../pagination";

export { PAGE_SIZE };

export function usePageParam(): number {
  const [params] = useSearchParams();
  const n = Number(params.get("page") ?? 1);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/** 50 rows per page, page number in the URL (?page=N); renders nothing unless there is more than one page. */
export function Pagination({ total, testId }: { total: number; testId: string }) {
  const [params, setParams] = useSearchParams();
  const page = usePageParam();
  const pages = pageCount(total);
  const go = (n: number, replace = false) => {
    const next = new URLSearchParams(params);
    next.set("page", String(n));
    setParams(next, { replace });
  };
  // A saved URL can point past the last page once rows are gone: land on the last page instead of an empty list.
  const target = clampPage(page, total);
  useEffect(() => {
    if (target !== page) go(target, true);
  });
  if (total <= PAGE_SIZE) return null;
  return (
    <nav data-testid="app-pagination" aria-label="Pagination" className="mt-4 flex items-center gap-3">
      <button type="button" data-testid={testId} className="btn-secondary" disabled={page <= 1} onClick={() => go(page - 1)}>
        Previous
      </button>
      <span>Page {page} of {pages}</span>
      <button type="button" data-testid={testId} className="btn-secondary" disabled={page >= pages} onClick={() => go(page + 1)}>
        Next
      </button>
    </nav>
  );
}

export function ConfirmDialog(props: {
  testId: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  confirmTestId?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30">
      <div role="dialog" aria-modal="true" data-testid={props.testId} className="card w-full max-w-md">
        <p className="mb-6">{props.message}</p>
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={props.onCancel}>{props.cancelLabel}</button>
          <button type="button" data-testid={props.confirmTestId} className={props.danger ? "btn-danger" : "btn-primary"} onClick={props.onConfirm}>
            {props.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Discard unsaved changes?" before leaving an edit form with changes (Q-025). */
export function DiscardDialog({ onDiscard, onKeep }: { onDiscard: () => void; onKeep: () => void }) {
  return (
    <ConfirmDialog testId="app-discard-modal" message="Discard unsaved changes?" confirmLabel="Discard" cancelLabel="Keep editing" confirmTestId="app-discard-confirm-btn" onConfirm={onDiscard} onCancel={onKeep} />
  );
}

export function EditLockBanner() {
  return (
    <div data-testid="app-edit-lock-banner" role="alert" className="mb-4 rounded-md border border-warning bg-surface px-4 py-3 text-warning">
      {COPY.editLocked}
    </div>
  );
}

export function NoPermission({ role }: { role?: Role }) {
  return (
    <div className="card mx-auto mt-8 max-w-lg text-center">
      <h1 data-testid="no-permission-message" className="mb-4 text-lg">{COPY.noPermission}</h1>
      <Link data-testid="no-permission-return-to-home-link" className="btn-primary" to={role ? landingFor(role) : "/"}>
        Return to home
      </Link>
    </div>
  );
}

/** The loading / error / empty anchors of UI_CONTRACT.md, per page (written out so each id is greppable). */
const LOADING: Record<string, ReactNode> = {
  "academic-data": <p data-testid="academic-data-loading" className="text-muted">Loading…</p>,
  "application-confirmation-status": <p data-testid="application-confirmation-status-loading" className="text-muted">Loading…</p>,
  "applications": <p data-testid="applications-loading" className="text-muted">Loading…</p>,
  "audit-log": <p data-testid="audit-log-loading" className="text-muted">Loading…</p>,
  "available-offerings": <p data-testid="available-offerings-loading" className="text-muted">Loading…</p>,
  "cycle-detail": <p data-testid="cycle-detail-loading" className="text-muted">Loading…</p>,
  "cycles": <p data-testid="cycles-loading" className="text-muted">Loading…</p>,
  "discipline-detail-edit": <p data-testid="discipline-detail-edit-loading" className="text-muted">Loading…</p>,
  "disciplines": <p data-testid="disciplines-loading" className="text-muted">Loading…</p>,
  "offering-detail-edit": <p data-testid="offering-detail-edit-loading" className="text-muted">Loading…</p>,
  "offering-detail": <p data-testid="offering-detail-loading" className="text-muted">Loading…</p>,
  "offerings": <p data-testid="offerings-loading" className="text-muted">Loading…</p>,
  "results": <p data-testid="results-loading" className="text-muted">Loading…</p>,
  "student-academic-detail-edit": <p data-testid="student-academic-detail-edit-loading" className="text-muted">Loading…</p>,
  "students": <p data-testid="students-loading" className="text-muted">Loading…</p>,
};
const ERROR_LINE: Record<string, (message: string) => ReactNode> = {
  "academic-data": (message) => <p data-testid="academic-data-error" role="alert" className="field-error">{message}</p>,
  "application-confirmation-status": (message) => <p data-testid="application-confirmation-status-error" role="alert" className="field-error">{message}</p>,
  "applications": (message) => <p data-testid="applications-error" role="alert" className="field-error">{message}</p>,
  "audit-log": (message) => <p data-testid="audit-log-error" role="alert" className="field-error">{message}</p>,
  "available-offerings": (message) => <p data-testid="available-offerings-error" role="alert" className="field-error">{message}</p>,
  "cycle-detail": (message) => <p data-testid="cycle-detail-error" role="alert" className="field-error">{message}</p>,
  "cycles": (message) => <p data-testid="cycles-error" role="alert" className="field-error">{message}</p>,
  "discipline-detail-edit": (message) => <p data-testid="discipline-detail-edit-error" role="alert" className="field-error">{message}</p>,
  "disciplines": (message) => <p data-testid="disciplines-error" role="alert" className="field-error">{message}</p>,
  "offering-detail-edit": (message) => <p data-testid="offering-detail-edit-error" role="alert" className="field-error">{message}</p>,
  "offering-detail": (message) => <p data-testid="offering-detail-error" role="alert" className="field-error">{message}</p>,
  "offerings": (message) => <p data-testid="offerings-error" role="alert" className="field-error">{message}</p>,
  "results": (message) => <p data-testid="results-error" role="alert" className="field-error">{message}</p>,
  "student-academic-detail-edit": (message) => <p data-testid="student-academic-detail-edit-error" role="alert" className="field-error">{message}</p>,
  "students": (message) => <p data-testid="students-error" role="alert" className="field-error">{message}</p>,
};
const EMPTY: Record<string, ReactNode> = {
  "academic-data": <p data-testid="academic-data-empty" className="card">Nothing found here.</p>,
  "application-confirmation-status": <p data-testid="application-confirmation-status-empty" className="card">Nothing found here.</p>,
  "cycle-detail": <p data-testid="cycle-detail-empty" className="card">Nothing found here.</p>,
  "discipline-detail-edit": <p data-testid="discipline-detail-edit-empty" className="card">Nothing found here.</p>,
  "offering-detail-edit": <p data-testid="offering-detail-edit-empty" className="card">Nothing found here.</p>,
  "student-academic-detail-edit": <p data-testid="student-academic-detail-edit-empty" className="card">Nothing found here.</p>,
};

export function PageState(props: { loading: boolean; error: unknown; testPrefix: string; children: ReactNode }) {
  if (props.loading) return <>{LOADING[props.testPrefix]}</>;
  if (props.error instanceof ApiError && props.error.status === 404 && EMPTY[props.testPrefix]) {
    return <>{EMPTY[props.testPrefix]}</>;
  }
  if (props.error) {
    // A server error (5xx) is worth another try; network failures already have the banner with its own Retry.
    const serverError = props.error instanceof ApiError && props.error.status >= 500;
    const message = props.error instanceof Error ? props.error.message : COPY.unexpected;
    return (
      <div className="flex flex-wrap items-center gap-3">
        {ERROR_LINE[props.testPrefix](message)}
        {serverError && <RetryButton />}
      </div>
    );
  }
  return <>{props.children}</>;
}

/** Refetches everything on the page after a failed request. */
export function RetryButton() {
  return (
    <button type="button" data-testid="app-retry-btn" className="btn-secondary" onClick={retryAfterNetworkError}>
      Retry
    </button>
  );
}

export const dateTime = (iso: string) => new Date(iso).toLocaleString();
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value: string): string => new Date(value).toISOString();
/** The input holds minute precision only: keep the stored ISO value (with its seconds) when the user did not change the field. */
export const keepIsoIfUnchanged = (local: string, original: string | null | undefined): string =>
  original && local === toLocalInput(original) ? original : fromLocalInput(local);

export const CYCLE_LABEL: Record<string, string> = {
  draft_setup: "Draft/Setup", open_for_applications: "Open", closed: "Closed", decision_processing: "Processing", results_published: "Published",
};
export const CYCLE_LABEL_LONG: Record<string, string> = {
  draft_setup: "Draft/Setup", open_for_applications: "Open for Applications", closed: "Closed", decision_processing: "Decision Processing", results_published: "Results Published",
};
export const APP_LABEL: Record<string, string> = {
  submitted: "Submitted", canceled: "Canceled", decision_pending: "Pending decision", enrolled: "Enrolled", rejected: "Rejected",
};
export const ELIGIBILITY_LABEL: Record<string, string> = {
  eligible: "Eligible: prerequisites completed.",
  prerequisite_not_completed: "Prerequisites not completed yet.",
  academic_data_unresolved: "Your academic data needs Secretary review.",
};
export const REASON_LABEL: Record<string, string> = {
  enrolled: "You were allocated a seat.",
  prerequisite_not_completed: "Prerequisites not completed.",
  no_seats_rank_too_low: "No seats left: other applicants ranked higher.",
};
