import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { PageState, Pagination, usePageParam } from "../components/ui";

export default function Offerings() {
  const page = usePageParam();
  const q = useQuery({ queryKey: ["secretary", "offerings", page], queryFn: ({ signal }) => api.catalog.offerings(page, signal) });
  const items = q.data?.items ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1>Offerings</h1>
        <Link data-testid="offerings-create-offering-btn" to="/secretary/offerings/new" className="btn-primary">Create Offering</Link>
      </div>
      <PageState loading={q.isPending} error={q.error} testPrefix="offerings">
        {(q.data?.total ?? 0) === 0 ? (
          <div data-testid="offerings-empty" className="card">
            <p>No offerings yet.</p>
            <Link to="/secretary/offerings/new" className="text-primary">Create the first offering</Link>
          </div>
        ) : (
          <>
            <div className="max-w-full overflow-x-auto card">
            <table className="table">
              <thead><tr><th>Discipline</th><th>Academic period</th><th>Section</th><th>Seat capacity</th></tr></thead>
              <tbody>
                {items.map((o) => (
                  <tr key={o.id} data-testid="offerings-row">
                    <td><Link data-testid="offerings-offering-row-link" to={`/secretary/offerings/${o.id}`} className="text-primary">{o.disciplineCode} {o.disciplineName}</Link></td>
                    <td>{o.academicPeriod}</td>
                    <td>{o.sectionCode}</td>
                    <td>{o.seatCapacity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination total={q.data?.total ?? 0} testId="offerings-pagination-btn" />
          </>
        )}
      </PageState>
    </div>
  );
}
