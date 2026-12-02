import { useQuery } from "@tanstack/react-query";
import { api } from "../api/services";
import { PageState, Pagination, dateTime, usePageParam } from "../components/ui";

export default function AuditLog() {
  const page = usePageParam();
  const q = useQuery({ queryKey: ["secretary", "audit", page], queryFn: ({ signal }) => api.audit.list(page, signal), staleTime: 0 });
  const items = q.data?.items ?? [];
  const total = q.data?.total ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <h1>Audit Log</h1>
      <PageState loading={q.isPending} error={q.error} testPrefix="audit-log">
        {total === 0 ? (
          <p data-testid="audit-log-empty" className="card">No changes recorded.</p>
        ) : (
          <>
            <div className="max-w-full overflow-x-auto card">
            <table className="table">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Object</th><th>Summary</th></tr></thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.id} data-testid="audit-log-row">
                    <td>{dateTime(e.timestamp)}</td>
                    <td>{e.actor.name}</td>
                    <td>{e.actionType.replace(/_/g, " ")}</td>
                    <td>{e.objectType} {e.objectId}</td>
                    <td>{e.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination total={total}testId="audit-log-pagination-btn" />
          </>
        )}
      </PageState>
    </div>
  );
}
