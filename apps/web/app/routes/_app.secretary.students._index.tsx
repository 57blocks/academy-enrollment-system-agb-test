import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { PageState, Pagination, usePageParam } from "../components/ui";

export default function Students() {
  const page = usePageParam();
  const q = useQuery({ queryKey: ["secretary", "students", page], queryFn: ({ signal }) => api.academic.students(page, signal) });
  const items = q.data?.items ?? [];
  return (
    <div className="flex flex-col gap-4">
      <h1>Student Academic Data</h1>
      <PageState loading={q.isPending} error={q.error} testPrefix="students">
        {(q.data?.total ?? 0) === 0 ? (
          <p data-testid="students-empty" className="card">No students yet. Preload student academic data to get started.</p>
        ) : (
          <>
            <div className="max-w-full overflow-x-auto card">
            <table className="table">
              <thead><tr><th>Student ID</th><th>Name</th><th>Completed credits</th><th>Grade average</th><th>Completed prerequisites</th><th>Review status</th></tr></thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.studentId} data-testid="students-row">
                    <td><Link data-testid="students-student-row-link" to={`/secretary/students/${s.studentId}`} className="text-primary">{s.studentId}</Link></td>
                    <td>{s.name}</td>
                    <td>{s.completedCredits ?? "—"}</td>
                    <td>{s.gradeAverage ?? "—"}</td>
                    <td data-testid="students-completed-prerequisites">{s.completedDisciplines.length ? s.completedDisciplines.map((d) => d.code).join(", ") : "—"}</td>
                    <td><span className="badge">{s.reviewStatus === "complete" ? "Complete" : "Needs review"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination total={q.data?.total ?? 0} testId="students-pagination-btn" />
          </>
        )}
      </PageState>
    </div>
  );
}
