import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { COPY } from "../copy";
import { PageState } from "../components/ui";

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
  const unavailable = o && !o.canApply
    ? o.myApplication?.status === "submitted" || o.myApplication?.status === "decision_pending"
      ? "You already have an active application for this offering."
      : o.myApplication?.status === "enrolled"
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
                <p data-testid="offering-detail-unavailable" className="text-muted">{unavailable}</p>
              )}
            </div>
          )}
        </PageState>
      )}
    </div>
  );
}
