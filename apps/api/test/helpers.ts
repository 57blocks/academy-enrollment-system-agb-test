/**
 * Shared helpers for the API unit/integration tests (vitest + real PostgreSQL, Fastify inject).
 *
 * Conventions every test file follows (they are the contract the implementation must meet):
 *  - `buildApp(options?)` in apps/api/src/app.ts is async and returns a Fastify instance
 *    (routes auto-registered, error handler from DEC-006, security from DEC-014). Options used by tests:
 *      clock?: () => Date                    time source for login rate-limit windows
 *      allocate?: typeof allocate            replaces the decision engine (fault injection)
 *      decisionJobDelayMs?: number           delay before the async decision job body starts, so a test can
 *                                            observe the `processing` state deterministically
 *      databaseUrl?: string                  connection string for the app's own Prisma client (stopped-DB test)
 *    On `ready` the app runs the decision-run watchdog once (restart recovery, DEC-008).
 *  - `prisma` is exported from apps/api/src/platform/db.ts.
 *  - The DB is the seeded `_test` database (`pnpm db:fresh`). Integration files run serially
 *    (data-layer §8: one shared database). Tests create their OWN data under a unique academic period
 *    and never count whole tables; Open cycles they create are closed again in afterAll
 *    (`closeCreatedOpenCycles`) so the seed's single open cycle stays the only one.
 *  - Passwords come from DEV_SEED_PASSWORD (loaded from the root .env by the vitest setup file).
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { prisma } from "../src/platform/db";

export { prisma };

export interface TestAppOptions {
  clock?: () => Date;
  allocate?: (...args: any[]) => any;
  decisionJobDelayMs?: number;
  databaseUrl?: string; // overrides DATABASE_URL for the app's own Prisma client (used to simulate a stopped database)
}

const apps: FastifyInstance[] = [];

export async function startApp(options: TestAppOptions = {}): Promise<FastifyInstance> {
  const app = await buildApp(options);
  await app.ready();
  apps.push(app);
  return app;
}

export async function stopApps(): Promise<void> {
  while (apps.length) await apps.pop()!.close();
}

export const uid = (): string => randomUUID().slice(0, 8);

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} must be set (the vitest setup loads the root .env)`);
  return v;
}

export const appOrigin = (): string => required("APP_ORIGIN");
export const seedPassword = (): string => required("DEV_SEED_PASSWORD");

export interface Res<T = any> {
  status: number;
  body: T;
  headers: Record<string, any>;
  setCookie: string[];
  raw: string;
}

/** A tiny API client bound to one app + one session cookie + one client IP. */
export class Client {
  constructor(
    readonly app: FastifyInstance,
    public cookie?: string,
    public ip: string = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`,
  ) {}

  async request<T = any>(method: string, url: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<Res<T>> {
    const headers: Record<string, string> = { origin: appOrigin(), ...extraHeaders };
    if (this.cookie) headers.cookie = this.cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await this.app.inject({
      method: method as any,
      url,
      headers,
      remoteAddress: this.ip,
      payload: body === undefined ? undefined : JSON.stringify(body),
    });
    let parsed: any = undefined;
    try {
      parsed = res.body ? JSON.parse(res.body) : undefined;
    } catch {
      parsed = res.body;
    }
    const sc = res.headers["set-cookie"];
    return {
      status: res.statusCode,
      body: parsed,
      headers: res.headers as Record<string, any>,
      setCookie: Array.isArray(sc) ? sc : sc ? [sc] : [],
      raw: res.body,
    };
  }
  get = <T = any>(url: string) => this.request<T>("GET", url);
  post = <T = any>(url: string, body?: unknown) => this.request<T>("POST", url, body);
  patch = <T = any>(url: string, body?: unknown) => this.request<T>("PATCH", url, body);
  put = <T = any>(url: string, body?: unknown) => this.request<T>("PUT", url, body);
}

export async function loginAs(app: FastifyInstance, email: string, password = seedPassword()): Promise<Client> {
  const client = new Client(app);
  const res = await client.post("/api/auth/login", { email, password });
  if (res.status !== 200) throw new Error(`login ${email} failed: ${res.status} ${res.raw}`);
  const cookie = res.setCookie.find((c) => c.startsWith("session="));
  if (!cookie) throw new Error("login did not set the session cookie");
  client.cookie = cookie.split(";")[0];
  return client;
}

export const secretary = (app: FastifyInstance) => loginAs(app, "secretary@example.edu");
export const ana = (app: FastifyInstance) => loginAs(app, "ana@example.edu"); // S001
export const bruno = (app: FastifyInstance) => loginAs(app, "bruno@example.edu"); // S002
export const clara = (app: FastifyInstance) => loginAs(app, "clara@example.edu"); // S003

/** All user-facing messages of a 400 { code, message, fieldErrors } body. */
export function messages(body: any): string[] {
  return [body?.message, ...(body?.fieldErrors ?? []).map((f: any) => f.message)].filter(Boolean);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------
// Seed lookups (the fixed records db:fresh creates — T-008)
// ---------------------------------------------------------------------------------------------
export async function seedDiscipline(code: string) {
  return prisma.discipline.findUniqueOrThrow({ where: { codeKey: code.toLowerCase() } });
}
export async function seedCycle(academicPeriod: string, cycleNumber: number) {
  return prisma.enrollmentCycle.findUniqueOrThrow({ where: { academicPeriod_cycleNumber: { academicPeriod, cycleNumber } } });
}
export async function seedOffering(code: string, sectionCode: string, academicPeriod: string) {
  const d = await seedDiscipline(code);
  return prisma.offering.findUniqueOrThrow({
    where: { disciplineId_academicPeriod_sectionCode: { disciplineId: d.id, academicPeriod, sectionCode } },
  });
}

// ---------------------------------------------------------------------------------------------
// Factories (direct DB writes for arranging a scenario; the behaviour under test goes through the API)
// ---------------------------------------------------------------------------------------------
const createdOpenCycles: string[] = [];

export async function makeDiscipline(o: { code?: string; name?: string; creditValue?: number; prerequisiteIds?: string[] } = {}) {
  const code = o.code ?? `T${uid()}`.toUpperCase();
  return prisma.discipline.create({
    data: {
      code,
      codeKey: code.toLowerCase(),
      name: o.name ?? `Discipline ${code}`,
      creditValue: o.creditValue ?? 3,
      prerequisites: { create: (o.prerequisiteIds ?? []).map((prerequisiteId) => ({ prerequisiteId })) },
    },
  });
}

export async function makeOffering(o: { disciplineId?: string; academicPeriod: string; sectionCode?: string; seatCapacity?: number }) {
  const disciplineId = o.disciplineId ?? (await makeDiscipline()).id;
  return prisma.offering.create({
    data: { disciplineId, academicPeriod: o.academicPeriod, sectionCode: o.sectionCode ?? "A", seatCapacity: o.seatCapacity ?? 2 },
  });
}

export async function makeCycle(o: {
  academicPeriod: string;
  cycleNumber?: number;
  status?: "draft_setup" | "open_for_applications" | "closed" | "decision_processing" | "results_published";
  startAt?: Date;
  endAt?: Date;
}) {
  const day = 86_400_000;
  const cycle = await prisma.enrollmentCycle.create({
    data: {
      academicPeriod: o.academicPeriod,
      cycleNumber: o.cycleNumber ?? 1,
      status: o.status ?? "draft_setup",
      applicationStartAt: o.startAt ?? new Date(Date.now() - day),
      applicationEndAt: o.endAt ?? new Date(Date.now() + 30 * day),
    },
  });
  if (cycle.status === "open_for_applications") createdOpenCycles.push(cycle.id);
  return cycle;
}

/** Call from afterAll in every file that creates Open cycles. */
export async function closeCreatedOpenCycles() {
  const ids = createdOpenCycles.splice(0);
  if (ids.length) {
    await prisma.enrollmentCycle.updateMany({
      where: { id: { in: ids }, status: "open_for_applications" },
      data: { status: "closed" },
    });
  }
}

export async function makeStudent(
  o: {
    id?: string;
    profile?: { completedCredits: number | null; gradeAverage: number | null; disciplineIds?: string[] } | null;
  } = {},
) {
  const id = o.id ?? `X${uid()}`.toUpperCase();
  const profile = o.profile === undefined ? { completedCredits: 100, gradeAverage: 8, disciplineIds: [] } : o.profile;
  return prisma.user.create({
    data: {
      id,
      role: "student",
      name: `Student ${id}`,
      email: `${id.toLowerCase()}@test.example`,
      passwordHash: "not-a-real-hash", // synthetic students never sign in
      ...(profile
        ? {
            academicProfile: {
              create: {
                completedCredits: profile.completedCredits,
                gradeAverage: profile.gradeAverage,
                reviewStatus:
                  profile.completedCredits !== null && profile.gradeAverage !== null ? "complete" : "needs_secretary_review",
                completedDisciplines: { create: (profile.disciplineIds ?? []).map((disciplineId) => ({ disciplineId })) },
              },
            },
          }
        : {}),
    },
  });
}

export async function makeApplication(o: {
  studentId: string;
  offeringId: string;
  cycleId: string;
  status?: "submitted" | "canceled" | "enrolled" | "rejected";
  reason?: "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low" | null;
  submittedAt?: Date;
  canceledAt?: Date | null;
}) {
  return prisma.application.create({
    data: {
      studentId: o.studentId,
      offeringId: o.offeringId,
      cycleId: o.cycleId,
      status: o.status ?? "submitted",
      reason: o.reason ?? null,
      ...(o.submittedAt ? { submittedAt: o.submittedAt } : {}),
      canceledAt: o.canceledAt ?? null,
    },
  });
}

export async function makeRun(o: {
  cycleId: string;
  status?: "processing" | "completed_unpublished" | "failed" | "overwritten" | "published";
  startedAt?: Date;
}) {
  return prisma.decisionRun.create({
    data: { cycleId: o.cycleId, status: o.status ?? "completed_unpublished", triggeredById: "SEC001", ...(o.startedAt ? { startedAt: o.startedAt } : {}) },
  });
}

export async function makeResult(o: {
  decisionRunId: string;
  applicationId: string;
  studentId: string;
  offeringId: string;
  decision: "enrolled" | "rejected";
  reason: "enrolled" | "prerequisite_not_completed" | "no_seats_rank_too_low";
  rankPosition?: number | null;
  published?: boolean;
}) {
  return prisma.enrollmentResult.create({
    data: {
      decisionRunId: o.decisionRunId,
      applicationId: o.applicationId,
      studentId: o.studentId,
      offeringId: o.offeringId,
      decision: o.decision,
      reason: o.reason,
      rankPosition: o.rankPosition ?? null,
      priorityCompletedCredits: 100,
      priorityGradeAverage: 8,
      publishedAt: o.published ? new Date() : null,
    },
  });
}

/** A published earlier cycle in which `studentId` was enrolled in `offeringId` (application + published result). */
export async function makePublishedEnrollment(o: { cycleId: string; offeringId: string; studentId: string }) {
  const application = await makeApplication({ ...o, status: "enrolled", reason: "enrolled" });
  const run = await makeRun({ cycleId: o.cycleId, status: "published" });
  await makeResult({
    decisionRunId: run.id,
    applicationId: application.id,
    studentId: o.studentId,
    offeringId: o.offeringId,
    decision: "enrolled",
    reason: "enrolled",
    rankPosition: 1,
    published: true,
  });
  return application;
}

export interface Scenario {
  period: string;
  discipline: Awaited<ReturnType<typeof makeDiscipline>>;
  offering: Awaited<ReturnType<typeof makeOffering>>;
  cycle: Awaited<ReturnType<typeof makeCycle>>;
  students: Awaited<ReturnType<typeof makeStudent>>[];
  applications: Awaited<ReturnType<typeof makeApplication>>[];
}

/**
 * A Closed cycle with one offering and one submitted application per applicant. Applicants get complete
 * profiles unless `profile: null` / incomplete credits are given.
 */
export async function makeClosedScenario(
  o: {
    seats?: number;
    applicants?: { completedCredits?: number | null; gradeAverage?: number | null; profile?: null }[];
    prerequisiteIds?: string[];
  } = {},
): Promise<Scenario> {
  const period = `P${uid()}`;
  const discipline = await makeDiscipline({ prerequisiteIds: o.prerequisiteIds });
  const offering = await makeOffering({ disciplineId: discipline.id, academicPeriod: period, seatCapacity: o.seats ?? 1 });
  const cycle = await makeCycle({ academicPeriod: period, cycleNumber: 1, status: "closed" });
  const students: Scenario["students"] = [];
  const applications: Scenario["applications"] = [];
  const applicants = o.applicants ?? [{ completedCredits: 110 }, { completedCredits: 90 }];
  for (const a of applicants) {
    const student = await makeStudent({
      profile:
        a.profile === null
          ? null
          : {
              completedCredits: a.completedCredits === undefined ? 100 : a.completedCredits,
              gradeAverage: a.gradeAverage === undefined ? 8 : a.gradeAverage,
              disciplineIds: (o.prerequisiteIds ?? []).slice(),
            },
    });
    students.push(student);
    applications.push(await makeApplication({ studentId: student.id, offeringId: offering.id, cycleId: cycle.id }));
  }
  return { period, discipline, offering, cycle, students, applications };
}

/** Poll GET /api/decision-runs/:id until the run leaves `processing`. */
export async function waitForRun(client: Client, runId: string, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const res = await client.get(`/api/decision-runs/${runId}`);
    if (res.status !== 200) throw new Error(`poll ${runId}: ${res.status} ${res.raw}`);
    if (res.body.status !== "processing") return res.body;
    if (Date.now() > deadline) throw new Error(`run ${runId} still processing after ${timeoutMs}ms`);
    await sleep(50);
  }
}

/** Wait for every processing run to finish (used between race rounds so the global lock is free). */
export async function waitForNoProcessingRun(timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while ((await prisma.decisionRun.count({ where: { status: "processing" } })) > 0) {
    if (Date.now() > deadline) throw new Error("a decision run is still processing");
    await sleep(50);
  }
}

export const rounds = () => Math.min(20, Number(process.env.TEST_ROUNDS) || 20);

export const PRD_COPY = {
  notOpen: "Applications are not open for this cycle.",
  duplicate: "You already have an active application for this offering.",
  alreadyEnrolled: "You are already enrolled in this offering.",
  unresolved: "Resolve all student academic data before running the decision.",
  alreadyProcessing: "Decision processing is already in progress.",
  locked: "Results are already published and locked.",
  editLocked: "Editing is locked while decision processing is in progress.",
} as const;
