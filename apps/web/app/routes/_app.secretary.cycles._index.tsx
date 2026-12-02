import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../api/client";
import { useEditLocked } from "../hooks";
import { useState } from "react";
import { api } from "../api/services";
import { CYCLE_LABEL, PageState, Pagination, dateTime, usePageParam } from "../components/ui";

export default function CycleDashboard() {
  const page = usePageParam();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const locked = useEditLocked();
  const [actionError, setActionError] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: async ({ id, kind }: { id: string; kind: "open" | "close" | "run" }): Promise<void> => {
      if (kind === "run") await api.enrollment.runDecision(id);
      else await api.cycles.setStatus(id, kind === "open" ? "open_for_applications" : "closed");
    },
    onSuccess: async () => (setActionError(null), qc.invalidateQueries({ queryKey: ["secretary"] })),
    onError: (e) => setActionError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });
  const q = useQuery({ queryKey: ["secretary", "cycles", page], queryFn: ({ signal }) => api.cycles.list(page, signal) });
  const items = q.data?.items ?? [];
  const closed = items.filter((c) => c.status === "closed");
  const readiness = useQueries({
    queries: closed.map((c) => ({ queryKey: ["secretary", "readiness", c.id], queryFn: ({ signal }: { signal: AbortSignal }) => api.cycles.readiness(c.id, signal) })),
  });
  const unresolved = new Set(closed.filter((_, i) => (readiness[i]?.data?.unresolvedApplicants.length ?? 0) > 0).map((c) => c.id));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1>Cycle Management Dashboard</h1>
        <Link data-testid="cycles-create-cycle-btn" to="/secretary/cycles/new" className="btn-primary">Create Cycle</Link>
      </div>
      {actionError && <p data-testid="cycles-action-error" role="alert" className="field-error">{actionError}</p>}
      <PageState loading={q.isPending} error={q.error} testPrefix="cycles">
        {(q.data?.total ?? 0) === 0 ? (
          <p data-testid="cycles-empty" className="card">No cycles yet. Create a cycle to start enrollment setup.</p>
        ) : (
          <>
            <div className="max-w-full overflow-x-auto card">
            <table className="table">
              <thead><tr><th>Period</th><th>Cycle</th><th>Application window</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} data-testid="cycles-row">
                    <td><Link data-testid="cycles-cycle-row-link" to={`/secretary/cycles/${c.id}`} className="text-primary">{c.academicPeriod}</Link></td>
                    <td>{c.cycleNumber}</td>
                    <td>{dateTime(c.applicationStartAt)} – {dateTime(c.applicationEndAt)}</td>
                    <td><span className="badge">{CYCLE_LABEL[c.status]}</span></td>
                    <td>
                      {c.status === "draft_setup" && (
                        <button type="button" data-testid="cycles-row-action-btn" className="btn-secondary mr-2" disabled={locked || act.isPending} onClick={() => act.mutate({ id: c.id, kind: "open" })}>Open applications</button>
                      )}
                      {c.status === "open_for_applications" && (
                        <button type="button" data-testid="cycles-row-action-btn" className="btn-secondary mr-2" disabled={locked || act.isPending} onClick={() => act.mutate({ id: c.id, kind: "close" })}>Close applications</button>
                      )}
                      {c.status === "closed" && !c.hasUnpublishedResults && (
                        <button type="button" data-testid="cycles-row-action-btn" className="btn-secondary mr-2" disabled={locked || act.isPending} onClick={() => act.mutate({ id: c.id, kind: "run" })}>Run Decision</button>
                      )}
                      {c.status === "closed" && c.hasUnpublishedResults && (
                        <button type="button" data-testid="cycles-row-action-btn" className="btn-secondary mr-2" onClick={() => navigate(`/secretary/cycles/${c.id}`)}>Publish Results</button>
                      )}
                      {unresolved.has(c.id) && (
                        <span data-testid="cycles-unresolved-indicator" className="text-warning">
                          Unresolved academic data —{" "}
                          <Link data-testid="cycles-unresolved-data-indicator-link" to="/secretary/students" className="underline">review students</Link>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination total={q.data?.total ?? 0} testId="cycles-pagination-btn" />
          </>
        )}
      </PageState>
    </div>
  );
}
