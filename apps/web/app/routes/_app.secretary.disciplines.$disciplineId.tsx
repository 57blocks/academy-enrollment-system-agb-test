import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { useToast } from "../components/Feedback";
import { DiscardDialog, EditLockBanner, PageState } from "../components/ui";
import { useEditLocked } from "../hooks";

export default function DisciplineEdit() {
  const { disciplineId = "new" } = useParams();
  const isNew = disciplineId === "new";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const locked = useEditLocked();
  const detail = useQuery({ queryKey: ["secretary", "discipline", disciplineId], queryFn: ({ signal }) => api.catalog.discipline(disciplineId, signal), enabled: !isNew });
  const all = useQuery({ queryKey: ["secretary", "all-disciplines"], queryFn: ({ signal }) => api.catalog.allDisciplines(signal) });

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [credit, setCredit] = useState("");
  const [prereqs, setPrereqs] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    const d = detail.data;
    if (!d) return;
    setCode(d.code);
    setName(d.name);
    setCredit(String(d.creditValue));
    setPrereqs(d.prerequisites.map((p) => p.id));
    setDirty(false);
  }, [detail.data]);

  const save = useMutation({
    mutationFn: () => {
      const body = { code, name, creditValue: credit.trim() === "" ? undefined : Number(credit), prerequisiteIds: prereqs };
      return isNew ? api.catalog.createDiscipline(body) : api.catalog.updateDiscipline(disciplineId, body);
    },
    onSuccess: async () => {
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ["secretary"] });
      toast("Discipline saved.");
      navigate("/secretary/disciplines");
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(e.fieldErrors.length ? [...new Set(e.fieldErrors.map((f) => f.message))] : [e.message]);
      else setErrors([e instanceof Error ? e.message : "Something went wrong. Try again."]);
    },
  });
  const edit = <T,>(set: (v: T) => void) => (v: T) => (setDirty(true), setErrors([]), set(v));
  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate("/secretary/disciplines"));
  const options = (all.data ?? []).filter((d) => d.id !== disciplineId);

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1>{isNew ? "Create Discipline" : "Edit Discipline"}</h1>
      {locked && <EditLockBanner />}
      <PageState loading={!isNew && detail.isPending} error={detail.error} testPrefix="discipline-detail-edit">
        <form className="card flex flex-col gap-4" noValidate onSubmit={(e) => (e.preventDefault(), save.mutate())}>
          <label className="flex flex-col gap-1">Code
            <input data-testid="discipline-detail-edit-code-input" className="field" value={code} disabled={locked} onChange={(e) => edit(setCode)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Name
            <input data-testid="discipline-detail-edit-name-input" className="field" value={name} disabled={locked} onChange={(e) => edit(setName)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Credit value
            <input data-testid="discipline-detail-edit-credit-value-input" className="field" inputMode="numeric" value={credit} disabled={locked} onChange={(e) => edit(setCredit)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Prerequisites
            <select
              data-testid="discipline-detail-edit-prerequisites-select" multiple size={6} className="field" disabled={locked} value={prereqs}
              onChange={(e) => edit(setPrereqs)(Array.from(e.target.selectedOptions, (o) => o.value))}
            >
              {options.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
            </select>
          </label>
          {all.error && <p role="alert" className="field-error">{all.error instanceof Error ? all.error.message : "Something went wrong. Try again."}</p>}
          {errors.length > 0 && (
            <div data-testid="discipline-detail-edit-error" role="alert" className="field-error">{errors.map((m) => <p key={m}>{m}</p>)}</div>
          )}
          <div className="flex gap-3">
            <button type="submit" data-testid="discipline-detail-edit-save-btn" className="btn-primary" disabled={locked || save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
            <button type="button" data-testid="discipline-detail-edit-cancel-btn" className="btn-secondary" onClick={cancel}>Cancel</button>
          </div>
        </form>
      </PageState>
      {confirmDiscard && <DiscardDialog onKeep={() => setConfirmDiscard(false)} onDiscard={() => navigate("/secretary/disciplines")} />}
    </div>
  );
}
