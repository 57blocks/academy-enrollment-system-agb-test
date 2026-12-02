import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { APP_LABEL, PageState, REASON_LABEL, Pagination, dateTime, usePageParam } from "../components/ui";

export default function MyApplications() {
  const page = usePageParam();
  const q = useQuery({ queryKey: ["student", "applications", page], queryFn: ({ signal }) => api.enrollment.applications(page, signal) });
  const items = q.data?.items ?? [];
  return (
    <div className="flex flex-col gap-4">
      <h1>My Applications &amp; Results</h1>
      <PageState loading={q.isPending} error={q.error} testPrefix="applications">
        {(q.data?.total ?? 0) === 0 ? (
          <div data-testid="applications-empty" className="card flex flex-col gap-3">
            <p>You have not applied to any offerings yet.</p>
            <Link data-testid="applications-browse-available-offerings-link" to="/student/offerings" className="btn-primary self-start">Browse Available Offerings</Link>
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {items.map((a) => (
                <li key={a.id} data-testid="applications-row" className="card flex items-center justify-between gap-4">
                  <div>
                    <Link data-testid="applications-application-row-link" to={`/student/applications/${a.id}`} className="font-semibold text-primary">
                      {a.disciplineCode}-{a.sectionCode} {a.disciplineName}
                    </Link>
                    <p className="text-muted">{a.academicPeriod} · cycle {a.cycleNumber} · {dateTime(a.submittedAt)}</p>
                    {a.status === "rejected" && a.reason && <p data-testid="applications-reason" className="text-muted">{REASON_LABEL[a.reason]}</p>}
                  </div>
                  <span className="badge">{APP_LABEL[a.status]}</span>
                </li>
              ))}
            </ul>
            <Pagination total={q.data?.total ?? 0} testId="applications-pagination-btn" />
            <Link data-testid="applications-browse-available-offerings-link" to="/student/offerings" className="text-primary">Browse Available Offerings</Link>
          </>
        )}
      </PageState>
    </div>
  );
}
