import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/services";
import { CYCLE_LABEL_LONG, ELIGIBILITY_LABEL, PageState } from "../components/ui";

export default function AvailableOfferings() {
  const q = useQuery({ queryKey: ["student", "offerings"], queryFn: ({ signal }) => api.enrollment.offerings(signal) });
  const items = q.data?.items ?? [];
  const cycles = q.data?.cycles?.length ? q.data.cycles : q.data?.cycle ? [q.data.cycle] : [];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1>Available Offerings</h1>
        <Link data-testid="available-offerings-view-my-applications-link" to="/student/applications" className="btn-secondary">View my applications</Link>
      </div>
      <PageState loading={q.isPending} error={q.error} testPrefix="available-offerings">
        {cycles.length > 0 && (
          // Every open cycle is named (several periods can be open at once); each row below names its own period and cycle.
          <p data-testid="available-offerings-cycle-status">
            {cycles.map((c) => `${c.academicPeriod} · cycle ${c.cycleNumber}: ${CYCLE_LABEL_LONG[c.status]}`).join(" | ")}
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
                  <p className="text-muted">{o.academicPeriod}{o.cycleNumber ? ` · cycle ${o.cycleNumber}` : ""}</p>
                  {o.alreadyEnrolled ? (
                    <p data-testid="available-offerings-eligibility" className="text-muted">You are already enrolled in this offering.</p>
                  ) : o.eligibility && <p data-testid="available-offerings-eligibility" className="text-muted">{ELIGIBILITY_LABEL[o.eligibility]}</p>}
                  <p className="text-muted">
                    {o.prerequisites.length ? `Prerequisites: ${o.prerequisites.map((p) => p.code).join(", ")}` : "No prerequisites"}
                  </p>
                </div>
                {o.myApplication && <span className="badge">Applied</span>}
                {!o.myApplication && !o.alreadyEnrolled && o.eligibility !== "academic_data_unresolved" && (
                  <Link data-testid="available-offerings-apply-link" to={`/student/offerings/${o.id}`} className="btn-primary">Apply</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </PageState>
    </div>
  );
}
