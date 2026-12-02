import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { PageState, Pagination, usePageParam } from "../components/ui";

export default function Disciplines() {
  const page = usePageParam();
  const q = useQuery({ queryKey: ["secretary", "disciplines", page], queryFn: ({ signal }) => api.catalog.disciplines(page, signal) });
  const items = q.data?.items ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1>Disciplines</h1>
        <Link data-testid="disciplines-create-discipline-btn" to="/secretary/disciplines/new" className="btn-primary">Create Discipline</Link>
      </div>
      <PageState loading={q.isPending} error={q.error} testPrefix="disciplines">
        {(q.data?.total ?? 0) === 0 ? (
          <div data-testid="disciplines-empty" className="card">
            <p>No disciplines yet.</p>
            <Link to="/secretary/disciplines/new" className="text-primary">Create the first discipline</Link>
          </div>
        ) : (
          <>
            <div className="max-w-full overflow-x-auto card">
            <table className="table">
              <thead><tr><th>Code</th><th>Name</th><th>Credit value</th><th>Prerequisites</th></tr></thead>
              <tbody>
                {items.map((d) => (
                  <tr key={d.id} data-testid="disciplines-row">
                    <td><Link data-testid="disciplines-discipline-row-link" to={`/secretary/disciplines/${d.id}`} className="text-primary">{d.code}</Link></td>
                    <td>{d.name}</td>
                    <td>{d.creditValue}</td>
                    <td>{d.prerequisiteCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination total={q.data?.total ?? 0} testId="disciplines-pagination-btn" />
          </>
        )}
      </PageState>
    </div>
  );
}
