import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { COPY } from "../copy";
import { CYCLE_LABEL_LONG, PageState } from "../components/ui";

/** Date and time of an application-window end, e.g. 12/2/2026, 9:00 AM. */
const windowDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-US")}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};

export default function OfferingDetail() {
  const { offeringId = "" } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["student", "offering", offeringId], queryFn: ({ signal }) => api.enrollment.offering(offeringId, signal) });
  const apply = useMutation({
    mutationFn: () => api.enrollment.apply(offeringId),
    onSuccess: async (application) => {
      await qc.invalidateQueries({ queryKey: ["student"] });
      navigate(`/student/applications/${application.id}`);
    },
  });
  const o = q.data;
  const active = o?.myApplication?.status === "submitted" || o?.myApplication?.status === "decision_pending";
  // An enrolment from an earlier cycle of the period (Q-009) is a different answer from "applications are not open".
  const unavailable = o && !o.canApply
    ? active
      ? COPY.duplicateApplication
      : o.alreadyEnrolled || o.myApplication?.status === "enrolled"
        ? COPY.alreadyEnrolled
        : COPY.notOpen
    : null;
  const notFound = q.error instanceof ApiError && q.error.status === 404;
  return (
    <div className="flex flex-col gap-4">
      <Link data-testid="offering-detail-back-link" to="/student/offerings" className="text-primary">← Back to Available Offerings</Link>
      {notFound ? (
        <p data-testid="offering-detail-empty" className="card">This offering does not exist.</p>
      ) : (
        <PageState loading={q.isPending} error={q.error} testPrefix="offering-detail">
          {o && (
            <div className="card flex flex-col gap-3">
              <h1>{o.disciplineCode}-{o.sectionCode} {o.disciplineName}</h1>
              <p>{o.academicPeriod}{o.cycle ? ` · cycle ${o.cycle.cycleNumber}` : ""}</p>
              {o.cycle && (
                <p data-testid="offering-detail-cycle" className="text-muted">
                  {CYCLE_LABEL_LONG[o.cycle.status]} · Applications {windowDate(o.cycle.applicationStartAt)} – {windowDate(o.cycle.applicationEndAt)}
                </p>
              )}
              <div data-testid="offering-detail-prerequisites">
                {o.prerequisites.length ? <>Prerequisites: {o.prerequisites.map((p) => `${p.code} ${p.name}`).join(", ")}</> : "No prerequisites"}
              </div>
              {apply.error && <p data-testid="offering-detail-error" role="alert" className="field-error">{apply.error.message}</p>}
              {o.canApply ? (
                <div>
                  <button type="button" data-testid="offering-detail-apply-btn" className="btn-primary" disabled={apply.isPending} onClick={() => apply.mutate()}>
                    {apply.isPending ? "Saving…" : "Apply"}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <p data-testid="offering-detail-unavailable" className="text-muted">{unavailable}</p>
                  {active && o.myApplication && (
                    <Link data-testid="offering-detail-view-application-link" to={`/student/applications/${o.myApplication.id}`} className="text-primary">
                      View existing application
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </PageState>
      )}
    </div>
  );
}
