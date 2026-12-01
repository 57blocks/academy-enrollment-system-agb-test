import { useEffect, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "../api/client";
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

/** The loading / error / empty anchors of UI_CONTRACT.md, per page. */
const STATE_IDS: Record<string, { loading: string; error: string; empty?: string }> = {
  "academic-data": { loading: "academic-data-loading", error: "academic-data-error", empty: "academic-data-empty" },
  "application-confirmation-status": { loading: "application-confirmation-status-loading", error: "application-confirmation-status-error", empty: "application-confirmation-status-empty" },
  "applications": { loading: "applications-loading", error: "applications-error" },
  "audit-log": { loading: "audit-log-loading", error: "audit-log-error" },
  "available-offerings": { loading: "available-offerings-loading", error: "available-offerings-error" },
  "cycle-detail": { loading: "cycle-detail-loading", error: "cycle-detail-error", empty: "cycle-detail-empty" },
  "cycles": { loading: "cycles-loading", error: "cycles-error" },
  "discipline-detail-edit": { loading: "discipline-detail-edit-loading", error: "discipline-detail-edit-error", empty: "discipline-detail-edit-empty" },
  "disciplines": { loading: "disciplines-loading", error: "disciplines-error" },
  "offering-detail-edit": { loading: "offering-detail-edit-loading", error: "offering-detail-edit-error", empty: "offering-detail-edit-empty" },
  "offering-detail": { loading: "offering-detail-loading", error: "offering-detail-error" },
  "offerings": { loading: "offerings-loading", error: "offerings-error" },
  "results": { loading: "results-loading", error: "results-error" },
  "student-academic-detail-edit": { loading: "student-academic-detail-edit-loading", error: "student-academic-detail-edit-error", empty: "student-academic-detail-edit-empty" },
  "students": { loading: "students-loading", error: "students-error" },
};

export function PageState(props: { loading: boolean; error: unknown; testPrefix: string; children: ReactNode }) {
  const ids = STATE_IDS[props.testPrefix];
  if (props.loading) return <p data-testid={ids.loading} className="text-muted">Loading…</p>;
  if (props.error instanceof ApiError && props.error.status === 404 && ids.empty) {
    return <p data-testid={ids.empty} className="card">Nothing found here.</p>;
  }
  if (props.error) {
    return (
      <p data-testid={ids.error} role="alert" className="field-error">
        {props.error instanceof Error ? props.error.message : "Something went wrong. Try again."}
      </p>
    );
  }
  return <>{props.children}</>;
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
export const REASON_LABEL: Record<string, string> = {
  enrolled: "You were allocated a seat.",
  prerequisite_not_completed: "Prerequisites not completed.",
  no_seats_rank_too_low: "No seats left: other applicants ranked higher.",
};
