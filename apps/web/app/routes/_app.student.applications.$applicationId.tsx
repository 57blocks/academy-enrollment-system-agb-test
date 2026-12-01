import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { useToast } from "../components/Feedback";
import { APP_LABEL, NoPermission, PageState, REASON_LABEL, dateTime } from "../components/ui";
import { useSession } from "../auth/use-session";

export default function ApplicationStatus() {
  const { applicationId = "" } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useSession();
  const q = useQuery({ queryKey: ["student", "application", applicationId], queryFn: ({ signal }) => api.enrollment.application(applicationId, signal) });
  const cancel = useMutation({
    mutationFn: () => api.enrollment.cancel(applicationId),
    onSuccess: async (a) => {
      qc.setQueryData(["student", "application", applicationId], a);
      await qc.invalidateQueries({ queryKey: ["student"] });
      toast("Application canceled.");
    },
  });
  if (q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 403)) return <NoPermission role={user?.role} />;
  const a = q.data;
  return (
    <div className="flex flex-col gap-4">
      <PageState loading={q.isPending} error={q.error} testPrefix="application-confirmation-status">
        {a && (
          <div className="card flex flex-col gap-3">
            <h1>{a.disciplineCode}-{a.sectionCode} {a.disciplineName}</h1>
            <p>{a.academicPeriod} · cycle {a.cycleNumber}</p>
            <p>Submitted: <span data-testid="application-confirmation-status-timestamp">{dateTime(a.submittedAt)}</span></p>
            <p>Status: <span data-testid="application-confirmation-status-status" className="badge">{APP_LABEL[a.status]}</span></p>
            {a.reason && (a.status === "enrolled" || a.status === "rejected") && (
              <p data-testid="application-confirmation-status-reason">{REASON_LABEL[a.reason]}</p>
            )}
            {cancel.error && <p data-testid="application-confirmation-status-error" role="alert" className="field-error">{cancel.error.message}</p>}
            {a.status === "submitted" && (
              <div>
                <button type="button" data-testid="application-confirmation-status-cancel-application-btn" className="btn-danger" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                  Cancel Application
                </button>
              </div>
            )}
          </div>
        )}
      </PageState>
      <div className="flex gap-4">
        <Link data-testid="application-confirmation-status-back-to-my-applications-link" to="/student/applications" className="text-primary">Back to My Applications</Link>
        <Link data-testid="application-confirmation-status-browse-offerings-link" to="/student/offerings" className="text-primary">Browse offerings</Link>
      </div>
    </div>
  );
}
