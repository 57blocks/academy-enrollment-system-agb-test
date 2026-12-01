import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { CYCLE_LABEL_LONG, PageState } from "../components/ui";

export default function AvailableOfferings() {
  const q = useQuery({ queryKey: ["student", "offerings"], queryFn: ({ signal }) => api.enrollment.offerings(signal) });
  const items = q.data?.items ?? [];
  const cycle = q.data?.cycle;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1>Available Offerings</h1>
        <Link data-testid="available-offerings-view-my-applications-link" to="/student/applications" className="btn-secondary">View my applications</Link>
      </div>
      <PageState loading={q.isPending} error={q.error} testPrefix="available-offerings">
        {cycle && (
          <p data-testid="available-offerings-cycle-status">
            {cycle.academicPeriod} · cycle {cycle.cycleNumber}: {CYCLE_LABEL_LONG[cycle.status]}
          </p>
        )}
        {items.length === 0 ? (
          <p data-testid="available-offerings-empty" className="card">No offerings are currently open for applications.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((o) => (
              <li key={o.id} data-testid="available-offerings-row" className="card flex items-center justify-between gap-4">
                <div>
                  <Link data-testid="available-offerings-offering-row-link" to={`/student/offerings/${o.id}`} className="font-semibold text-primary">
                    {o.disciplineCode}-{o.sectionCode} {o.disciplineName}
                  </Link>
                  <p className="text-muted">
                    {o.prerequisites.length ? `Prerequisites: ${o.prerequisites.map((p) => p.code).join(", ")}` : "No prerequisites"}
                  </p>
                </div>
                {o.myApplication && <span className="badge">Applied</span>}
              </li>
            ))}
          </ul>
        )}
      </PageState>
    </div>
  );
}
