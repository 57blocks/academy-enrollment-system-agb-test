import { useQuery } from "@tanstack/react-query";
import { api } from "../api/services";
import { PageState } from "../components/ui";

export default function MyAcademicData() {
  const q = useQuery({ queryKey: ["student", "academic-data"], queryFn: ({ signal }) => api.academic.mine(signal) });
  const d = q.data;
  return (
    <div className="flex flex-col gap-4">
      <h1>My Academic Data</h1>
      <PageState loading={q.isPending} error={q.error} testPrefix="academic-data">
        {d && (
          <dl className="card grid max-w-xl grid-cols-[180px_1fr] gap-3">
            <dt className="text-muted">Completed credits</dt>
            <dd data-testid="academic-data-completed-credits">{d.completedCredits ?? "—"}</dd>
            <dt className="text-muted">Grade average</dt>
            <dd data-testid="academic-data-grade-average">{d.gradeAverage ?? "—"}</dd>
            <dt className="text-muted">Completed disciplines</dt>
            <dd data-testid="academic-data-completed-disciplines">
              {d.completedDisciplines.length ? d.completedDisciplines.map((x) => x.code).join(", ") : "None recorded"}
            </dd>
            <dt className="text-muted">Review status</dt>
            <dd data-testid="academic-data-review-status">{d.reviewStatus === "complete" ? "Complete" : "Needs Secretary review."}</dd>
          </dl>
        )}
      </PageState>
    </div>
  );
}
