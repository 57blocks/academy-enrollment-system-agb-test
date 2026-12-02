import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { CYCLE_LABEL, PageState, Pagination, dateTime, usePageParam } from "../components/ui";

export default function CycleDashboard() {
  const page = usePageParam();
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
      <PageState loading={q.isPending} error={q.error} testPrefix="cycles">
        {(q.data?.total ?? 0) === 0 ? (
          <p data-testid="cycles-empty" className="card">No cycles yet. Create a cycle to start enrollment setup.</p>
        ) : (
          <>
            <table className="table card">
              <thead><tr><th>Period</th><th>Cycle</th><th>Application window</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} data-testid="cycles-row">
                    <td><Link data-testid="cycles-cycle-row-link" to={`/secretary/cycles/${c.id}`} className="text-primary">{c.academicPeriod}</Link></td>
                    <td>{c.cycleNumber}</td>
                    <td>{dateTime(c.applicationStartAt)} – {dateTime(c.applicationEndAt)}</td>
                    <td><span className="badge">{CYCLE_LABEL[c.status]}</span></td>
                    <td>
                      {c.status === "closed" && (
                        <Link data-testid="cycles-row-action-link" to={`/secretary/cycles/${c.id}`} className="btn-secondary mr-2">
                          {c.hasUnpublishedResults ? "Publish Results" : "Run Decision"}
                        </Link>
                      )}
                      {c.status === "open_for_applications" && (
                        <Link data-testid="cycles-row-action-link" to={`/secretary/cycles/${c.id}`} className="btn-secondary mr-2">Close applications</Link>
                      )}
                      {c.status === "draft_setup" && (
                        <Link data-testid="cycles-row-action-link" to={`/secretary/cycles/${c.id}`} className="btn-secondary mr-2">Open applications</Link>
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
            <Pagination total={q.data?.total ?? 0} testId="cycles-pagination-btn" />
          </>
        )}
      </PageState>
    </div>
  );
}
