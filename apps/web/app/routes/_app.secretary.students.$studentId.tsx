import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { profileSchema } from "@enrollment/shared";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { useToast } from "../components/Feedback";
import { COPY } from "../copy";
import { DiscardDialog, EditLockBanner, PageState, dateTime } from "../components/ui";
import { useEditLocked } from "../hooks";

export default function StudentEdit() {
  const { studentId = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const locked = useEditLocked();
  const detail = useQuery({ queryKey: ["secretary", "student", studentId], queryFn: ({ signal }) => api.academic.student(studentId, signal) });
  const all = useQuery({ queryKey: ["secretary", "all-disciplines"], queryFn: ({ signal }) => api.catalog.allDisciplines(signal) });

  const [credits, setCredits] = useState("");
  const [grade, setGrade] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const dirtyRef = useRef(false);
  const hydratedFor = useRef<string | null>(null);
  const markDirty = (v: boolean) => { dirtyRef.current = v; setDirty(v); };

  useEffect(() => {
    const s = detail.data;
    if (!s) return;
    // A refetch must not overwrite unsaved edits; a different student always hydrates.
    if (dirtyRef.current && hydratedFor.current === studentId) return;
    hydratedFor.current = studentId;
    setCredits(s.completedCredits === null ? "" : String(s.completedCredits));
    setGrade(s.gradeAverage === null ? "" : String(s.gradeAverage));
    setDone(s.completedDisciplines.map((d) => d.id));
    markDirty(false);
  }, [detail.data, studentId]);

  // Unparseable text becomes NaN so the shared schema rejects it; JSON would otherwise turn NaN into null ("cleared").
  const body = () => ({
    completedCredits: credits.trim() === "" ? null : /^\d+$/.test(credits.trim()) ? Number(credits.trim()) : NaN,
    gradeAverage: grade.trim() === "" ? null : /^\d+(\.\d+)?$/.test(grade.trim()) ? Number(grade.trim()) : NaN,
    completedDisciplineIds: done,
  });

  const submit = () => {
    const parsed = profileSchema.safeParse(body());
    if (!parsed.success) {
      setErrors([...new Set(parsed.error.issues.map((i) => i.message))]);
      return;
    }
    save.mutate(parsed.data);
  };

  const save = useMutation({
    mutationFn: (payload: { completedCredits: number | null; gradeAverage: number | null; completedDisciplineIds: string[] }) => api.academic.saveProfile(studentId, payload),
    onSuccess: async (saved) => {
      markDirty(false);
      qc.setQueryData(["secretary", "student", studentId], saved);
      await qc.invalidateQueries({ queryKey: ["secretary"] });
      toast("Student academic data saved.");
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(e.fieldErrors.length ? [...new Set(e.fieldErrors.map((f) => f.message))] : [e.message]);
    },
  });
  const edit = <T,>(set: (v: T) => void) => (v: T) => (markDirty(true), setErrors([]), set(v));
  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate("/secretary/students"));
  const s = detail.data;
  // Saving incomplete data is allowed (AC-009), but the Secretary is told which required field is still missing (R-327, R-328).
  const missing = s ? ([s.completedCredits === null && COPY.creditsRequired, s.gradeAverage === null && COPY.gradeRequired] as (string | false)[]).filter((m): m is string => !!m) : [];

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1>Student Academic Data{s ? `: ${s.name} (${s.studentId})` : ""}</h1>
      {locked && <EditLockBanner />}
      <PageState loading={detail.isPending} error={detail.error} testPrefix="student-academic-detail-edit">
        <form className="card flex flex-col gap-4" noValidate onSubmit={(e) => (e.preventDefault(), submit())}>
          <p>Review status: <span data-testid="student-academic-detail-edit-review-status" className="badge">{s?.reviewStatus === "complete" ? "Complete" : "Needs review"}</span></p>
          <p data-testid="student-academic-detail-edit-updated" className="text-muted">Last updated: {s?.updatedAt ? dateTime(s.updatedAt) : "not updated yet"}</p>
          {missing.length > 0 && (
            <div data-testid="student-academic-detail-edit-missing" role="status" className="field-error">{missing.map((m) => <p key={m}>{m}</p>)}</div>
          )}
          <label className="flex flex-col gap-1">Completed credits
            <input data-testid="student-academic-detail-edit-completed-credits-input" className="field" inputMode="numeric" value={credits} disabled={locked} onChange={(e) => edit(setCredits)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Grade average
            <input data-testid="student-academic-detail-edit-grade-average-input" className="field" inputMode="decimal" value={grade} disabled={locked} onChange={(e) => edit(setGrade)(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">Completed disciplines
            <select
              data-testid="student-academic-detail-edit-completed-disciplines-select" multiple size={6} className="field" disabled={locked} value={done}
              onChange={(e) => edit(setDone)(Array.from(e.target.selectedOptions, (o) => o.value))}
            >
              {(all.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
            </select>
          </label>
          {errors.length > 0 && (
            <div data-testid="student-academic-detail-edit-error" role="alert" className="field-error">{errors.map((m) => <p key={m}>{m}</p>)}</div>
          )}
          <div className="flex gap-3">
            <button type="submit" data-testid="student-academic-detail-edit-save-btn" className="btn-primary" disabled={locked || save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
            <button type="button" data-testid="student-academic-detail-edit-cancel-btn" className="btn-secondary" onClick={cancel}>Cancel</button>
          </div>
        </form>
      </PageState>
      {confirmDiscard && <DiscardDialog onKeep={() => setConfirmDiscard(false)} onDiscard={() => navigate("/secretary/students")} />}
    </div>
  );
}
