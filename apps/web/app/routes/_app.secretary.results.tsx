import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, type RunStatus } from "../api/services";
import { ApiError } from "../api/client";
import { useToast } from "../components/Feedback";
import { CYCLE_LABEL, ConfirmDialog, PageState, REASON_LABEL } from "../components/ui";

const RUN_LABEL: Record<RunStatus, string> = {
  processing: "Processing", completed_unpublished: "Ready to publish", failed: "Failed", overwritten: "Overwritten", published: "Published",
};

export default function Results() {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [blocker, setBlocker] = useState<string | null>(null);

  const cycles = useQuery({ queryKey: ["secretary", "cycles-for-results"], queryFn: ({ signal }) => api.cycles.all(signal) });
  const list = cycles.data ?? [];
  const chosen = params.get("cycleId") ?? list.find((c) => c.status !== "draft_setup" && c.status !== "open_for_applications")?.id ?? list[0]?.id;
  const inList = list.find((c) => c.id === chosen);
  // A cycle outside the first page (or reached via ?cycleId=) is fetched by id.
  const extra = useQuery({ queryKey: ["secretary", "cycle", chosen], queryFn: ({ signal }) => api.cycles.get(chosen!, signal), enabled: !!chosen && !!cycles.data && !inList });
  const cycle = inList ?? extra.data;
  const options = cycle && !inList ? [...list, cycle] : list;

  const results = useQuery({
    queryKey: ["secretary", "results", chosen],
    queryFn: ({ signal }) => api.enrollment.results(chosen!, signal),
    enabled: !!chosen,
    refetchInterval: (q) => (q.state.data?.latestRun?.status === "processing" ? 2000 : false),
  });
  const data = results.data;
  const run = data?.latestRun;
  // Once results are published the published run is what the page reports, not an earlier failed rerun.
  const shownStatus: RunStatus | null = data?.resultsRunStatus === "published" ? "published" : run?.status ?? null;
  const refresh = () => qc.invalidateQueries({ queryKey: ["secretary"] });
  const fail = (e: unknown) => setBlocker(e instanceof ApiError ? e.message : null);

  const start = useMutation({ mutationFn: () => api.enrollment.runDecision(chosen!), onSuccess: async () => (setBlocker(null), refresh()), onError: fail });
  const publish = useMutation({
    mutationFn: () => api.enrollment.publish(chosen!),
    onSuccess: async () => {
      setConfirm(false);
      setBlocker(null);
      await refresh();
      toast("Results published and locked.");
    },
    onError: (e) => (setConfirm(false), fail(e)),
  });

  const closed = data?.cycleStatus === "closed";
  const hasResult = data?.resultsRunStatus === "completed_unpublished";
  const enrolledCount = (data?.offerings ?? []).reduce((n, o) => n + o.enrolled.length, 0);
  const rejectedCount = (data?.offerings ?? []).reduce((n, o) => n + o.rejected.length, 0);
  const blocks = (data?.offerings ?? []).filter((o) => o.enrolled.length || o.rejected.length);

  return (
    <div className="flex flex-col gap-4">
      <h1>Results</h1>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">Cycle
          <select
            data-testid="results-cycle-selector-select" className="field" value={chosen ?? ""}
            onChange={(e) => { setParams({ cycleId: e.target.value }); setBlocker(null); }}
          >
            {options.map((c) => <option key={c.id} value={c.id}>{c.academicPeriod} · cycle {c.cycleNumber} ({CYCLE_LABEL[c.status]})</option>)}
          </select>
        </label>
        {cycle && <Link data-testid="results-cycle-link-link" to={`/secretary/cycles/${cycle.id}`} className="text-primary">Cycle details</Link>}
        <Link data-testid="results-audit-log-link" to="/secretary/audit-log" className="text-primary">Audit Log</Link>
      </div>
      {blocker && <p data-testid="results-error" role="alert" className="field-error">{blocker}</p>}
      <PageState loading={cycles.isPending || (!!chosen && results.isPending)} error={cycles.error ?? results.error} testPrefix="results">
        {!chosen && <p data-testid="results-empty" className="card">No cycles yet.</p>}
        {data && (
          <>
            <div className="card flex flex-wrap items-center gap-4">
              <p>Run status: <span data-testid="results-run-status" className="badge">{shownStatus ? RUN_LABEL[shownStatus] : "No run yet"}</span></p>
              {shownStatus && shownStatus !== "failed" && shownStatus !== "processing" && (
                <p data-testid="results-counts" className="text-muted">Enrolled: {enrolledCount} · Rejected: {rejectedCount}{" "}</p>
              )}
              {shownStatus === "failed" && <p className="field-error">Decision run failed. No results were changed. Run the decision again.</p>}
              {closed && !hasResult && (
                <button type="button" data-testid="results-run-decision-btn" className="btn-primary" disabled={start.isPending} onClick={() => start.mutate()}>Run Decision</button>
              )}
              {closed && hasResult && (
                <>
                  <button type="button" data-testid="results-rerun-decision-btn" className="btn-secondary" disabled={start.isPending} onClick={() => start.mutate()}>Rerun Decision</button>
                  <button type="button" data-testid="results-publish-results-btn" className="btn-primary" onClick={() => setConfirm(true)}>Publish Results</button>
                </>
              )}
            </div>
            {!run && <p data-testid="results-empty" className="card">No decision has been run for this cycle yet.</p>}
            {blocks.map((o) => (
              <section key={o.offeringId} data-testid="results-offering" className="card flex flex-col gap-3">
                <h2>{o.disciplineCode}-{o.sectionCode}</h2>
                <p className="text-muted">Seats: {o.seatCapacity} · available {o.availableSeats} · remaining {o.remainingSeats}</p>
                <div>
                  <h3 className="font-medium">Enrolled ({o.enrolled.length}){" "}</h3>
                  <ul className="flex flex-col gap-1">
                    {o.enrolled.map((e) => (
                      <li key={e.applicationId} data-testid="results-enrolled-row">#{e.rankPosition} {e.name} ({e.studentId}) · {e.completedCredits} credits · grade {e.gradeAverage}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-medium">Rejected ({o.rejected.length}){" "}</h3>
                  <ul className="flex flex-col gap-1">
                    {o.rejected.map((r) => (
                      <li key={r.applicationId} data-testid="results-rejected-row">{r.rankPosition ? `#${r.rankPosition} ` : ""}{r.name} ({r.studentId}) — {REASON_LABEL[r.reason]}</li>
                    ))}
                  </ul>
                </div>
              </section>
            ))}
          </>
        )}
      </PageState>
      {confirm && (
        <ConfirmDialog
          testId="results-publish-confirmation-modal" message="Publish results for this cycle? Published results are final and cannot be changed."
          confirmLabel="Publish" cancelLabel="Cancel" onConfirm={() => publish.mutate()} onCancel={() => setConfirm(false)}
        />
      )}
    </div>
  );
}
