import { get, patch, post, put, type Page } from "./client";

export type Role = "student" | "secretary";
export interface User { id: string; name: string; email: string; role: Role }
export type CycleStatus = "draft_setup" | "open_for_applications" | "closed" | "decision_processing" | "results_published";
export type AppStatus = "submitted" | "canceled" | "decision_pending" | "enrolled" | "rejected";
export type RunStatus = "processing" | "completed_unpublished" | "failed" | "overwritten" | "published";
export type Reason = "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low";

export interface Discipline { id: string; code: string; name: string; creditValue: number; prerequisiteCount: number }
export interface DisciplineDetail { id: string; code: string; name: string; creditValue: number; prerequisites: { id: string; code: string; name: string }[] }
export interface Offering { id: string; disciplineId: string; disciplineCode: string; disciplineName: string; academicPeriod: string; sectionCode: string; seatCapacity: number }
export interface StudentRow { studentId: string; name: string; completedCredits: number | null; gradeAverage: number | null; completedDisciplines: { id: string; code: string; name: string }[]; reviewStatus: "complete" | "needs_secretary_review" }
export interface StudentDetail extends StudentRow { completedDisciplines: { id: string; code: string; name: string }[]; updatedAt: string | null }
export interface Cycle { id: string; cycleNumber: number; academicPeriod: string; applicationStartAt: string; applicationEndAt: string; decisionActionDate: string | null; status: CycleStatus; hasUnpublishedResults?: boolean }
export interface CycleApplication { id: string; studentId: string; studentName: string; offeringId: string; disciplineCode: string; disciplineName: string; sectionCode: string; submittedAt: string; status: AppStatus; reason: Reason | null }
export type Eligibility = "eligible" | "prerequisite_not_completed" | "academic_data_unresolved";
export interface Run { id: string; cycleId: string; status: RunStatus; startedAt: string; completedAt: string | null; failureMessage: string | null }
export interface StudentApplication { id: string; offeringId: string; disciplineCode: string; disciplineName: string; academicPeriod: string; sectionCode: string; cycleId: string; cycleNumber: number; submittedAt: string; status: AppStatus; reason: Reason | null }
export interface BrowseOffering { id: string; disciplineCode: string; disciplineName: string; academicPeriod: string; sectionCode: string; cycleId?: string; cycleNumber?: number; eligibility?: Eligibility; alreadyEnrolled?: boolean; prerequisites: { code: string; name: string }[]; myApplication: { id: string; status: AppStatus } | null }
export interface CycleSummary { id: string; cycleNumber: number; academicPeriod?: string; status: CycleStatus; applicationStartAt: string; applicationEndAt: string }
export interface OfferingDetail { id: string; disciplineCode: string; disciplineName: string; academicPeriod: string; sectionCode: string; prerequisites: { code: string; name: string }[]; cycle: CycleSummary | null; canApply: boolean; alreadyEnrolled?: boolean; myApplication: { id: string; status: AppStatus } | null }
export interface ResultsOffering {
  offeringId: string; disciplineCode: string; sectionCode: string; seatCapacity: number; availableSeats: number; remainingSeats: number;
  enrolled: { applicationId: string; studentId: string; name: string; rankPosition: number; completedCredits: number; gradeAverage: number; submittedAt: string }[];
  rejected: { applicationId: string; studentId: string; name: string; rankPosition: number | null; reason: Reason }[];
}
export interface CycleResults { cycleId: string; cycleStatus: CycleStatus; latestRun: Run | null; resultsRunStatus: "completed_unpublished" | "published" | null; offerings: ResultsOffering[] }
export interface AuditEntry { id: string; timestamp: string; actor: { id: string; name: string }; actionType: string; objectType: string; objectId: string; summary: string; before: unknown; after: unknown }

const qs = (params: Record<string, string | number | undefined>) => {
  const s = Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  return s ? `?${s}` : "";
};

/** Every call from a page goes through `api.<service>.<method>` — no raw fetch in views. */
export const api = {
  auth: {
    login: (email: string, password: string) => post<{ user: User }>("/api/auth/login", { email, password }),
    logout: () => post<{ ok: boolean }>("/api/auth/logout"),
    me: (signal?: AbortSignal) => get<{ user: User }>("/api/auth/me", signal),
  },
  catalog: {
    disciplines: (page = 1, signal?: AbortSignal) => get<Page<Discipline>>(`/api/disciplines${qs({ page })}`, signal),
    /** Every discipline (picker): walks all API pages so nothing is silently cut off. */
    allDisciplines: async (signal?: AbortSignal) => {
      const out: Discipline[] = [];
      for (let page = 1; ; page++) {
        const res = await get<Page<Discipline>>(`/api/disciplines${qs({ page, pageSize: 50 })}`, signal);
        out.push(...res.items);
        if (out.length >= res.total || res.items.length === 0) return out;
      }
    },
    discipline: (id: string, signal?: AbortSignal) => get<DisciplineDetail>(`/api/disciplines/${id}`, signal),
    createDiscipline: (b: unknown) => post<DisciplineDetail>("/api/disciplines", b),
    updateDiscipline: (id: string, b: unknown) => patch<DisciplineDetail>(`/api/disciplines/${id}`, b),
    offerings: (page = 1, signal?: AbortSignal) => get<Page<Offering>>(`/api/offerings${qs({ page })}`, signal),
    /** Every offering of one academic period (the offerings a cycle covers, Q-004): walks all pages. */
    offeringsOfPeriod: async (academicPeriod: string, signal?: AbortSignal) => {
      const out: Offering[] = [];
      for (let page = 1; ; page++) {
        const res = await get<Page<Offering>>(`/api/offerings${qs({ page, pageSize: 50, academicPeriod })}`, signal);
        out.push(...res.items);
        if (out.length >= res.total || res.items.length === 0) return out;
      }
    },
    offering: (id: string, signal?: AbortSignal) => get<Offering>(`/api/offerings/${id}`, signal),
    createOffering: (b: unknown) => post<Offering>("/api/offerings", b),
    updateOffering: (id: string, b: unknown) => patch<Offering>(`/api/offerings/${id}`, b),
  },
  academic: {
    students: (page = 1, signal?: AbortSignal) => get<Page<StudentRow>>(`/api/students${qs({ page })}`, signal),
    student: (id: string, signal?: AbortSignal) => get<StudentDetail>(`/api/students/${id}`, signal),
    saveProfile: (id: string, b: unknown) => put<StudentDetail>(`/api/students/${id}/academic-profile`, b),
    mine: (signal?: AbortSignal) => get<StudentDetail>("/api/me/academic-profile", signal),
  },
  cycles: {
    list: (page = 1, signal?: AbortSignal) => get<Page<Cycle>>(`/api/cycles${qs({ page, pageSize: 50 })}`, signal),
    /** Every cycle (selectors): walks all pages so none past the first 50 is unreachable. */
    all: async (signal?: AbortSignal) => {
      const out: Cycle[] = [];
      for (let page = 1; ; page++) {
        const res = await get<Page<Cycle>>(`/api/cycles${qs({ page, pageSize: 50 })}`, signal);
        out.push(...res.items);
        if (out.length >= res.total || res.items.length === 0) return out;
      }
    },
    get: (id: string, signal?: AbortSignal) => get<Cycle>(`/api/cycles/${id}`, signal),
    applications: (id: string, page = 1, signal?: AbortSignal) => get<Page<CycleApplication>>(`/api/cycles/${id}/applications${qs({ page })}`, signal),
    create: (b: unknown) => post<Cycle>("/api/cycles", b),
    update: (id: string, b: unknown) => patch<Cycle>(`/api/cycles/${id}`, b),
    setStatus: (id: string, status: "open_for_applications" | "closed") => patch<Cycle>(`/api/cycles/${id}/status`, { status }),
    readiness: (id: string, signal?: AbortSignal) => get<{ cycleId: string; canRun: boolean; unresolvedApplicants: { studentId: string; name: string }[] }>(`/api/cycles/${id}/decision-readiness`, signal),
  },
  enrollment: {
    offerings: (signal?: AbortSignal) => get<{ cycle: CycleSummary | null; cycles?: CycleSummary[]; items: BrowseOffering[] }>("/api/student/offerings", signal),
    offering: (id: string, signal?: AbortSignal) => get<OfferingDetail>(`/api/student/offerings/${id}`, signal),
    applications: (page = 1, signal?: AbortSignal) => get<Page<StudentApplication>>(`/api/student/applications${qs({ page })}`, signal),
    application: (id: string, signal?: AbortSignal) => get<StudentApplication>(`/api/student/applications/${id}`, signal),
    apply: (offeringId: string) => post<StudentApplication>("/api/student/applications", { offeringId }),
    cancel: (id: string) => post<StudentApplication>(`/api/student/applications/${id}/cancellation`),
    runDecision: (cycleId: string) => post<Run>(`/api/cycles/${cycleId}/decision-runs`),
    run: (id: string, signal?: AbortSignal) => get<Run>(`/api/decision-runs/${id}`, signal),
    results: (cycleId: string, signal?: AbortSignal) => get<CycleResults>(`/api/cycles/${cycleId}/results`, signal),
    publish: (cycleId: string) => post<{ cycleId: string; status: "results_published"; publishedAt: string }>(`/api/cycles/${cycleId}/publication`),
  },
  audit: {
    list: (page = 1, signal?: AbortSignal) => get<Page<AuditEntry>>(`/api/audit-log${qs({ page })}`, signal),
  },
};
