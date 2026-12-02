import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError, errorMessage } from "../api/client";
import { COPY } from "../copy";
import { useToast } from "../components/Feedback";
import { APP_LABEL, CYCLE_LABEL_LONG, REASON_LABEL, ConfirmDialog, DiscardDialog, EditLockBanner, PageState, Pagination, dateTime, keepIsoIfUnchanged, toLocalInput, usePageParam } from "../components/ui";
import { useEditLocked } from "../hooks";

export default function CycleDetail() {
  const { cycleId = "new" } = useParams();
  const isNew = cycleId === "new";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const locked = useEditLocked();
  const detail = useQuery({ queryKey: ["secretary", "cycle", cycleId], queryFn: ({ signal }) => api.cycles.get(cycleId, signal), enabled: !isNew,
    refetchInterval: (q) => (q.state.data?.status === "decision_processing" ? 2000 : false),
  });
  const status = detail.data?.status;
  const results = useQuery({
    queryKey: ["secretary", "cycle-results", cycleId],
    queryFn: ({ signal }) => api.enrollment.results(cycleId, signal),
    enabled: !isNew && !!status && status !== "draft_setup" && status !== "open_for_applications",
    refetchInterval: (q) => (q.state.data?.latestRun?.status === "processing" ? 2000 : false),
  });

  const appPage = usePageParam();
  const offeringsQ = useQuery({
    queryKey: ["secretary", "cycle-offerings", detail.data?.academicPeriod],
    queryFn: ({ signal }) => api.catalog.offeringsOfPeriod(detail.data!.academicPeriod, signal),
    enabled: !isNew && !!detail.data,
  });
  const appsQ = useQuery({
    queryKey: ["secretary", "cycle-applications", cycleId, appPage],
    queryFn: ({ signal }) => api.cycles.applications(cycleId, appPage, signal),
    enabled: !isNew && !!detail.data,
  });
  const [confirmPublish, setConfirmPublish] = useState(false);
  const publish = useMutation({
    mutationFn: () => api.enrollment.publish(cycleId),
    onSuccess: async () => {
      setConfirmPublish(false);
      setErrors([]);
      await refresh();
      toast("Results published and locked.");
    },
    onError: (e) => (setConfirmPublish(false), showError(e)),
  });

  const [number, setNumber] = useState("");
  const [period, setPeriod] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [decisionDate, setDecisionDate] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    const c = detail.data;
    if (!c) return;
    setNumber(String(c.cycleNumber));
    setPeriod(c.academicPeriod);
    setStart(toLocalInput(c.applicationStartAt));
    setEnd(toLocalInput(c.applicationEndAt));
    setDecisionDate(toLocalInput(c.decisionActionDate));
    setDirty(false);
  }, [detail.data]);

  const showError = (e: unknown) => {
    if (e instanceof ApiError) setErrors(e.fieldErrors.length ? [...new Set(e.fieldErrors.map((f) => f.message))] : [e.message]);
    else setErrors([errorMessage(e)]);
  };
  const refresh = () => qc.invalidateQueries({ queryKey: ["secretary"] });

  const save = useMutation({
    mutationFn: () => {
      const body = {
        cycleNumber: number.trim() === "" ? undefined : Number(number),
        academicPeriod: period,
        applicationStartAt: start ? keepIsoIfUnchanged(start, detail.data?.applicationStartAt) : undefined,
        applicationEndAt: end ? keepIsoIfUnchanged(end, detail.data?.applicationEndAt) : undefined,
        decisionActionDate: decisionDate ? keepIsoIfUnchanged(decisionDate, detail.data?.decisionActionDate) : null,
      };
      return isNew ? api.cycles.create(body) : api.cycles.update(cycleId, body);
    },
    onSuccess: async (saved) => {
      setDirty(false);
      await refresh();
      toast("Cycle saved.");
      if (isNew) navigate(`/secretary/cycles/${saved.id}`);
    },
    onError: showError,
  });
  const setStatus = useMutation({
    mutationFn: (next: "open_for_applications" | "closed") => api.cycles.setStatus(cycleId, next),
    onSuccess: async () => (setErrors([]), refresh()),
    onError: showError,
  });
  const run = useMutation({
    mutationFn: () => api.enrollment.runDecision(cycleId),
    onSuccess: async () => {
      await refresh();
      navigate(`/secretary/results?cycleId=${cycleId}`);
    },
    onError: showError,
  });

  const edit = <T,>(set: (v: T) => void) => (v: T) => (setDirty(true), setErrors([]), set(v));
  const readOnly = locked || (!isNew && status !== "draft_setup");
  const latestRun = results.data?.latestRun;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Link
        data-testid="cycle-detail-back-link"
        to="/secretary/cycles"
        className="text-primary"
        onClick={(e) => {
          if (dirty) (e.preventDefault(), setConfirmDiscard(true));
        }}
      >← Back to Cycle Management Dashboard</Link>
      <h1>{isNew ? "Create Cycle" : "Cycle Detail"}</h1>
      {locked && <EditLockBanner />}
      <PageState loading={!isNew && detail.isPending} error={detail.error} testPrefix="cycle-detail">
        {!isNew && status && (
          <p>Status: <span data-testid="cycle-detail-status" className="badge">{CYCLE_LABEL_LONG[status]}</span></p>
        )}
        {!isNew && status && status !== "draft_setup" && status !== "open_for_applications" && (
          <p>Decision: <span data-testid="cycle-detail-run-status" className="badge">{
            results.data?.resultsRunStatus === "published" ? "Published"
              : latestRun ? ({ processing: "Processing", completed_unpublished: "Ready to publish", failed: "Failed", overwritten: "Overwritten", published: "Published" } as const)[latestRun.status]
              : "No run yet"
          }</span></p>
        )}
        {status === "decision_processing" && <p data-testid="cycle-detail-processing" role="status" className="card">Decision Processing… edits are locked.</p>}
        {status === "closed" && latestRun?.status === "failed" && (
          <p data-testid="cycle-detail-run-failed" role="alert" className="field-error">{COPY.runFailed}</p>
        )}
        <form className="card flex flex-col gap-4" noValidate onSubmit={(e) => (e.preventDefault(), save.mutate())}>
          <label className="flex flex-col gap-1">Cycle number
            <input data-testid="cycle-detail-cycle-number-input" className="field" inputMode="numeric" value={number} disabled={readOnly} onChange={(e) => edit(setNumber)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Academic period
            <input data-testid="cycle-detail-academic-period-input" className="field" value={period} disabled={readOnly} onChange={(e) => edit(setPeriod)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Application start
            <input data-testid="cycle-detail-application-start-input" type="datetime-local" className="field" value={start} disabled={readOnly} onChange={(e) => edit(setStart)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Application end
            <input data-testid="cycle-detail-application-end-input" type="datetime-local" className="field" value={end} disabled={readOnly} onChange={(e) => edit(setEnd)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Decision action date (optional)
            <input data-testid="cycle-detail-decision-action-date-input" type="datetime-local" className="field" value={decisionDate} disabled={readOnly} onChange={(e) => edit(setDecisionDate)(e.target.value)} />
          </label>
          {errors.length > 0 && <div data-testid="cycle-detail-error" role="alert" className="field-error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
          <div className="flex flex-wrap gap-3">
            {(isNew || status === "draft_setup") && (
              <button type="submit" data-testid="cycle-detail-save-btn" className="btn-primary" disabled={locked || save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
            )}
            {status === "draft_setup" && (
              <button type="button" data-testid="cycle-detail-open-applications-btn" className="btn-secondary" disabled={locked || dirty || setStatus.isPending} onClick={() => setStatus.mutate("open_for_applications")}>Open applications</button>
            )}
            {status === "open_for_applications" && (
              <button type="button" data-testid="cycle-detail-close-applications-btn" className="btn-secondary" disabled={locked || setStatus.isPending} onClick={() => setStatus.mutate("closed")}>Close applications</button>
            )}
            {status === "closed" && (
              <button type="button" data-testid="cycle-detail-run-decision-btn" className="btn-primary" disabled={locked || run.isPending} onClick={() => run.mutate()}>Run Decision</button>
            )}
            {status === "closed" && detail.data?.hasUnpublishedResults && (
              <button type="button" data-testid="cycle-detail-publish-results-btn" className="btn-primary" disabled={locked || publish.isPending} onClick={() => setConfirmPublish(true)}>Publish Results</button>
            )}
            {(status === "closed" || status === "decision_processing" || status === "results_published") && (
              <Link data-testid="cycle-detail-view-results-link" to={`/secretary/results?cycleId=${cycleId}`} className="btn-secondary">View results</Link>
            )}
          </div>
        </form>
        {!isNew && detail.data && (
          <>
            <section className="card flex flex-col gap-2">
              <h2>Offerings in {detail.data.academicPeriod}</h2>
              {offeringsQ.data?.length ? (
                <ul data-testid="cycle-detail-offerings">
                  {offeringsQ.data.map((o) => (
                    <li key={o.id} data-testid="cycle-detail-offering-row">{o.disciplineCode} — {o.disciplineName}, section {o.sectionCode} ({o.seatCapacity} {o.seatCapacity === 1 ? "seat" : "seats"})</li>
                  ))}
                </ul>
              ) : <p data-testid="cycle-detail-offerings-empty" className="text-muted">No offerings for this period yet.</p>}
            </section>
            <section className="card flex flex-col gap-2">
              <h2>Applications</h2>
              {(appsQ.data?.total ?? 0) === 0 ? (
                <p data-testid="cycle-detail-applications-empty" className="text-muted">No applications yet.</p>
              ) : (
                <>
                  <div className="max-w-full overflow-x-auto">
                  <table className="table">
                    <thead><tr><th>Student</th><th>Offering</th><th>Submitted</th><th>Status</th><th>Reason</th></tr></thead>
                    <tbody>
                      {appsQ.data!.items.map((a) => (
                        <tr key={a.id} data-testid="cycle-detail-application-row">
                          <td>{a.studentName} ({a.studentId})</td>
                          <td>{a.disciplineCode} {a.sectionCode}</td>
                          <td>{dateTime(a.submittedAt)}</td>
                          <td>{APP_LABEL[a.status] ?? a.status}</td>
                          <td>{a.reason ? REASON_LABEL[a.reason] : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                  <Pagination total={appsQ.data!.total} testId="cycle-detail-applications-pagination-btn" />
                </>
              )}
            </section>
          </>
        )}
      </PageState>
      {confirmPublish && (
        <ConfirmDialog
          testId="cycle-detail-publish-confirmation-modal" message="Publish results for this cycle? Published results are final and cannot be changed."
          confirmLabel="Publish" cancelLabel="Cancel" onConfirm={() => publish.mutate()} onCancel={() => setConfirmPublish(false)}
        />
      )}
      {confirmDiscard && <DiscardDialog onKeep={() => setConfirmDiscard(false)} onDiscard={() => navigate("/secretary/cycles")} />}
    </div>
  );
}
