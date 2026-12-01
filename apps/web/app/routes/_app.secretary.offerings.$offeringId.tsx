import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { useToast } from "../components/Feedback";
import { DiscardDialog, EditLockBanner, PageState } from "../components/ui";
import { useEditLocked } from "../hooks";

export default function OfferingEdit() {
  const { offeringId = "new" } = useParams();
  const isNew = offeringId === "new";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const locked = useEditLocked();
  const detail = useQuery({ queryKey: ["secretary", "offering", offeringId], queryFn: ({ signal }) => api.catalog.offering(offeringId, signal), enabled: !isNew });
  const disciplines = useQuery({ queryKey: ["secretary", "all-disciplines"], queryFn: ({ signal }) => api.catalog.allDisciplines(signal) });

  const [disciplineId, setDisciplineId] = useState("");
  const [period, setPeriod] = useState("");
  const [section, setSection] = useState("");
  const [capacity, setCapacity] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    const o = detail.data;
    if (!o) return;
    setDisciplineId(o.disciplineId);
    setPeriod(o.academicPeriod);
    setSection(o.sectionCode);
    setCapacity(String(o.seatCapacity));
    setDirty(false);
  }, [detail.data]);

  const save = useMutation({
    mutationFn: () => {
      const body = { disciplineId: disciplineId || undefined, academicPeriod: period, sectionCode: section, seatCapacity: capacity.trim() === "" ? undefined : Number(capacity) };
      return isNew ? api.catalog.createOffering(body) : api.catalog.updateOffering(offeringId, body);
    },
    onSuccess: async () => {
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ["secretary"] });
      toast("Offering saved.");
      navigate("/secretary/offerings");
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(e.fieldErrors.length ? [...new Set(e.fieldErrors.map((f) => f.message))] : [e.message]);
      else setErrors([e instanceof Error ? e.message : "Something went wrong. Try again."]);
    },
  });
  const edit = <T,>(set: (v: T) => void) => (v: T) => (setDirty(true), setErrors([]), set(v));
  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate("/secretary/offerings"));

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1>{isNew ? "Create Offering" : "Edit Offering"}</h1>
      {locked && <EditLockBanner />}
      <PageState loading={!isNew && detail.isPending} error={detail.error} testPrefix="offering-detail-edit">
        <form className="card flex flex-col gap-4" noValidate onSubmit={(e) => (e.preventDefault(), save.mutate())}>
          <label className="flex flex-col gap-1">Discipline
            <select data-testid="offering-detail-edit-discipline-select" className="field" value={disciplineId} disabled={locked} onChange={(e) => edit(setDisciplineId)(e.target.value)}>
              <option value="">Select a discipline</option>
              {(disciplines.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">Academic period
            <input data-testid="offering-detail-edit-academic-period-input" className="field" value={period} disabled={locked} onChange={(e) => edit(setPeriod)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Section code
            <input data-testid="offering-detail-edit-section-code-input" className="field" value={section} disabled={locked} onChange={(e) => edit(setSection)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Seat capacity
            <input data-testid="offering-detail-edit-seat-capacity-input" className="field" inputMode="numeric" value={capacity} disabled={locked} onChange={(e) => edit(setCapacity)(e.target.value)} />
          </label>
          {disciplines.error && <p role="alert" className="field-error">{disciplines.error instanceof Error ? disciplines.error.message : "Something went wrong. Try again."}</p>}
          {errors.length > 0 && (
            <div data-testid="offering-detail-edit-error" role="alert" className="field-error">{errors.map((m) => <p key={m}>{m}</p>)}</div>
          )}
          <div className="flex items-center gap-3">
            <button type="submit" data-testid="offering-detail-edit-save-btn" className="btn-primary" disabled={locked || save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
            <button type="button" data-testid="offering-detail-edit-cancel-btn" className="btn-secondary" onClick={cancel}>Cancel</button>
            {!isNew && <Link data-testid="offering-detail-edit-view-results-link" to="/secretary/results" className="text-primary">View results</Link>}
          </div>
        </form>
      </PageState>
      {confirmDiscard && <DiscardDialog onKeep={() => setConfirmDiscard(false)} onDiscard={() => navigate("/secretary/offerings")} />}
    </div>
  );
}
