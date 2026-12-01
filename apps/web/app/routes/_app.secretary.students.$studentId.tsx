import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { api } from "../api/services";
import { ApiError } from "../api/client";
import { useToast } from "../components/Feedback";
import { DiscardDialog, EditLockBanner, PageState } from "../components/ui";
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

  useEffect(() => {
    const s = detail.data;
    if (!s) return;
    setCredits(s.completedCredits === null ? "" : String(s.completedCredits));
    setGrade(s.gradeAverage === null ? "" : String(s.gradeAverage));
    setDone(s.completedDisciplines.map((d) => d.id));
    setDirty(false);
  }, [detail.data]);

  const save = useMutation({
    mutationFn: () => api.academic.saveProfile(studentId, {
      completedCredits: credits.trim() === "" ? null : Number(credits),
      gradeAverage: grade.trim() === "" ? null : Number(grade),
      completedDisciplineIds: done,
    }),
    onSuccess: async (saved) => {
      setDirty(false);
      qc.setQueryData(["secretary", "student", studentId], saved);
      await qc.invalidateQueries({ queryKey: ["secretary"] });
      toast("Student academic data saved.");
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(e.fieldErrors.length ? [...new Set(e.fieldErrors.map((f) => f.message))] : [e.message]);
    },
  });
  const edit = <T,>(set: (v: T) => void) => (v: T) => (setDirty(true), setErrors([]), set(v));
  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate("/secretary/students"));
  const s = detail.data;

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1>Student Academic Data{s ? `: ${s.name}` : ""}</h1>
      {locked && <EditLockBanner />}
      <PageState loading={detail.isPending} error={detail.error} testPrefix="student-academic-detail-edit">
        <form className="card flex flex-col gap-4" noValidate onSubmit={(e) => (e.preventDefault(), save.mutate())}>
          <p>Review status: <span data-testid="student-academic-detail-edit-review-status" className="badge">{s?.reviewStatus === "complete" ? "Complete" : "Needs review"}</span></p>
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
