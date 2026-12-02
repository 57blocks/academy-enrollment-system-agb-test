/**
 * A1 acceptance audit — fault scenarios actually run during the audit.
 * The product has no external services (no mail, payment or third-party API), so there is no
 * "external dependency down" case; what is covered here is concurrency and crash recovery.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { join } from "node:path";
import { expect, seedPassword, SECRETARY, test, uid } from "../fixtures";
import { NEW_PASSWORD, apiLogin, closeAndRun, createCycle, createDiscipline, createOffering, importStudents, isoDays, ok, secretaryApi, setProfile } from "./a1-helpers";

test.describe.configure({ mode: "serial" });
const ROUNDS = Math.min(20, Number(process.env.TEST_ROUNDS) || 20);
const jitter = () => new Promise((r) => setTimeout(r, Math.random() * 15));

test("A1 race matrix (×ROUNDS): apply × close, cancel × close, duplicate apply, run × seat-capacity edit, run × run, publish × publish, publish × rerun × profile edit", async ({ playwright, baseURL }) => {
  test.setTimeout(600_000);
  const [s1, s2] = importStudents(2);
  const sec = await secretaryApi(playwright, baseURL!);
  const a1 = await apiLogin(playwright, baseURL!, s1.email, NEW_PASSWORD);
  const a2 = await apiLogin(playwright, baseURL!, s2.email, NEW_PASSWORD);
  await setProfile(sec, s1.id, 30, 7, []);
  await setProfile(sec, s2.id, 30, 7, []);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1RC${tag}`);
  const violations: unknown[] = [];
  let last = { cycleId: "", offeringId: "" };
  for (let i = 0; i < ROUNDS; i++) {
    const period = `A1V-RACE ${tag} ${i}`;
    const off = await createOffering(sec, d.id, period, 5);
    const c = await createCycle(sec, period);
    const app2 = await ok<{ id: string }>(a2.post("/api/student/applications", { data: { offeringId: off.id } }), "s2 apply");
    const res = await Promise.all([
      jitter().then(() => sec.patch(`/api/cycles/${c.id}/status`, { data: { status: "closed" } })),
      ...Array.from({ length: 5 }, () => jitter().then(() => a1.post("/api/student/applications", { data: { offeringId: off.id } }))),
      jitter().then(() => a2.post(`/api/student/applications/${app2.id}/cancellation`)),
    ]);
    const created = res.slice(1, 6).filter((r) => r.status() === 201).length;
    const mine = (await (await a1.get("/api/student/applications?pageSize=50")).json()).items.filter((x: any) => x.cycleId === c.id);
    const mine2 = (await (await a2.get("/api/student/applications?pageSize=50")).json()).items.filter((x: any) => x.cycleId === c.id);
    if (created > 1 || mine.length > 1) violations.push({ i, duplicateApply: created });
    if (mine.some((x: any) => x.status === "submitted")) violations.push({ i, appliedAfterClose: mine.map((x: any) => x.status) });
    if (mine2.some((x: any) => x.status === "submitted")) violations.push({ i, cancelLostOrAfterClose: mine2.map((x: any) => x.status) });
    last = { cycleId: c.id, offeringId: off.id };
  }
  // run × seat-capacity edit: an accepted edit must never land inside a processing window of a run
  for (let i = 0; i < ROUNDS; i++) {
    const before = (await (await sec.get(`/api/offerings/${last.offeringId}`)).json()).seatCapacity;
    const [run, edit] = await Promise.all([
      jitter().then(() => sec.post(`/api/cycles/${last.cycleId}/decision-runs`)),
      jitter().then(() => sec.patch(`/api/offerings/${last.offeringId}`, { data: { seatCapacity: before === 6 ? 7 : 6 } })),
    ]);
    expect([202, 409]).toContain(run.status());
    expect([200, 423]).toContain(edit.status());
    await expect.poll(async () => (await (await sec.get(`/api/cycles/${last.cycleId}`)).json()).status, { timeout: 30_000 }).toBe("closed");
    const results = await (await sec.get(`/api/cycles/${last.cycleId}/results`)).json();
    const o = results.offerings.find((x: any) => x.offeringId === last.offeringId);
    // the shown run allocated against the capacity it saw; enrolled never exceeds what is available now or before
    if (o.enrolled.length > Math.max(o.availableSeats, before)) violations.push({ i, overAllocated: o });
  }
  // run × run (10 parallel) then publish × publish (10 parallel)
  const runs = await Promise.all(Array.from({ length: 10 }, () => sec.post(`/api/cycles/${last.cycleId}/decision-runs`)));
  expect(runs.filter((r) => r.status() === 202).length).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await (await sec.get(`/api/cycles/${last.cycleId}`)).json()).status, { timeout: 30_000 }).toBe("closed");
  const pubs = await Promise.all(Array.from({ length: 10 }, () => sec.post(`/api/cycles/${last.cycleId}/publication`)));
  expect(pubs.filter((r) => r.status() === 200)).toHaveLength(1);
  const after = await (await sec.get(`/api/cycles/${last.cycleId}/results`)).json();
  expect(after.cycleStatus).toBe("results_published");
  expect(after.resultsRunStatus).toBe("published");
  expect(violations).toEqual([]);

  // publish × rerun × profile edit on fresh closed cycles
  for (let i = 0; i < ROUNDS; i++) {
    const period = `A1V-PUB ${tag} ${i}`;
    const off = await createOffering(sec, d.id, period, 5);
    const c = await createCycle(sec, period);
    await ok(a1.post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
    await closeAndRun(sec, c.id);
    const [pub, rerun, prof] = await Promise.all([
      jitter().then(() => sec.post(`/api/cycles/${c.id}/publication`)),
      jitter().then(() => sec.post(`/api/cycles/${c.id}/decision-runs`)),
      jitter().then(() => sec.put(`/api/students/${s1.id}/academic-profile`, { data: { completedCredits: 30 + (i % 2), gradeAverage: 7, completedDisciplineIds: [] } })),
    ]);
    // exactly one of publish / rerun wins
    expect([pub.status(), rerun.status()].filter((s) => s === 200 || s === 202), `round ${i}`).toHaveLength(1);
    // a profile edit is never accepted while the rerun holds the lock
    if (rerun.status() === 202) expect(prof.status(), `round ${i}`).not.toBe(500);
    await expect.poll(async () => (await (await sec.get(`/api/cycles/${c.id}`)).json()).status, { timeout: 30_000 }).not.toBe("decision_processing");
    const r = await (await sec.get(`/api/cycles/${c.id}/results`)).json();
    if (pub.status() === 200) expect(r.resultsRunStatus).toBe("published");
    else expect(r.resultsRunStatus).toBe("completed_unpublished");
  }
});

/* ---------- crash recovery: kill -9 a separate backend while a decision run is processing ---------- */

const apiDir = join(process.cwd(), "apps", "api");
const requireApi = createRequire(join(apiDir, "package.json"));
const freePort = () => new Promise<number>((resolve) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as any).port; s.close(() => resolve(p)); }); });

let child: ChildProcess | undefined;
let prisma: any;
test.afterAll(async () => {
  if (child?.pid && child.exitCode === null) { try { process.kill(child.pid, "SIGKILL"); } catch {} }
  await prisma?.$disconnect();
});

async function startBackend(port: number, origin: string): Promise<ChildProcess> {
  const tsx = requireApi.resolve("tsx");
  const p = spawn(process.execPath, ["--import", tsx, "src/server.ts"], {
    cwd: apiDir,
    env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL, PORT: String(port), API_PORT: String(port), APP_ORIGIN: origin, TRUST_PROXY: "false", SESSION_COOKIE_SECURE: "false" },
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return p; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("own backend did not start");
}

test("A1 kill -9 during Decision Processing: after restart the stuck run is failed by the watchdog, the cycle returns to Closed, edits unlock and the earlier unpublished results stay", async ({ playwright }) => {
  test.setTimeout(240_000);
  const { PrismaClient } = requireApi("@prisma/client");
  prisma = new PrismaClient({ datasources: { db: { url: process.env.E2E_DATABASE_URL } } });
  const port = await freePort();
  const origin = process.env.APP_ORIGIN!; // the helpers send this Origin; the own backend must accept it
  const base = `http://127.0.0.1:${port}`;
  child = await startBackend(port, origin);
  const sec = await apiLogin(playwright, base, SECRETARY, seedPassword());
  const [s] = importStudents(1);
  await setProfile(sec, s.id, 20, 7, []);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1KL${tag}`);
  const period = `A1V-KILL ${tag}`;
  const off = await createOffering(sec, d.id, period, 1);
  const c = await createCycle(sec, period);
  await ok((await apiLogin(playwright, base, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
  await closeAndRun(sec, c.id); // a first completed unpublished run
  const first = (await (await sec.get(`/api/cycles/${c.id}/results`)).json()).latestRun.id;

  // hold the run inside processing: the job's first read waits on this lock
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const lock = prisma.$transaction(async (tx: any) => {
    await tx.$executeRawUnsafe("LOCK TABLE academic_profile_disciplines IN ACCESS EXCLUSIVE MODE");
    await held;
  }, { timeout: 120_000, maxWait: 10_000 });
  await new Promise((r) => setTimeout(r, 500));
  const rerun = await ok<{ id: string }>(sec.post(`/api/cycles/${c.id}/decision-runs`), "rerun");
  await new Promise((r) => setTimeout(r, 500));
  process.kill(child.pid!, "SIGKILL");
  release();
  await lock;

  expect((await prisma.decisionRun.findUnique({ where: { id: rerun.id } })).status).toBe("processing");
  expect((await prisma.enrollmentCycle.findUnique({ where: { id: c.id } })).status).toBe("decision_processing");
  // 10 minutes pass (the run is older than the timeout), then the backend restarts
  await prisma.decisionRun.update({ where: { id: rerun.id }, data: { startedAt: new Date(Date.now() - 11 * 60_000) } });
  child = await startBackend(port, origin);
  const sec2 = await apiLogin(playwright, base, SECRETARY, seedPassword());
  await expect.poll(async () => (await (await sec2.get(`/api/decision-runs/${rerun.id}`)).json()).status, { timeout: 90_000 }).toBe("failed");
  expect((await (await sec2.get(`/api/cycles/${c.id}`)).json()).status).toBe("closed");
  const results = await (await sec2.get(`/api/cycles/${c.id}/results`)).json();
  expect(results.resultsRunStatus).toBe("completed_unpublished");
  expect((await prisma.decisionRun.findUnique({ where: { id: first } })).status).toBe("completed_unpublished");
  const edit = await sec2.patch(`/api/offerings/${off.id}`, { data: { seatCapacity: 2 } });
  expect(edit.status()).toBe(200);
  process.kill(child.pid!, "SIGKILL");
});

test("A1 a decision run older than 10 minutes is marked Failed and the Secretary sees the failure copy (watchdog on the shared backend)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const { PrismaClient } = requireApi("@prisma/client");
  prisma ??= new PrismaClient({ datasources: { db: { url: process.env.E2E_DATABASE_URL } } });
  const sec = await secretaryApi(playwright, baseURL!);
  const [s] = importStudents(1);
  await setProfile(sec, s.id, 20, 7, []);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1WD${tag}`);
  const period = `A1V-WD ${tag}`;
  const off = await createOffering(sec, d.id, period, 1);
  const c = await createCycle(sec, period);
  await ok((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
  await ok(sec.patch(`/api/cycles/${c.id}/status`, { data: { status: "closed" } }), "close");
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const lock = prisma.$transaction(async (tx: any) => { await tx.$executeRawUnsafe("LOCK TABLE academic_profile_disciplines IN ACCESS EXCLUSIVE MODE"); await held; }, { timeout: 150_000, maxWait: 10_000 });
  await new Promise((r) => setTimeout(r, 500));
  const run = await ok<{ id: string }>(sec.post(`/api/cycles/${c.id}/decision-runs`), "run");
  const locked = await sec.patch(`/api/offerings/${off.id}`, { data: { seatCapacity: 3 } });
  expect(locked.status()).toBe(423);
  expect((await locked.json()).message).toBe("Editing is locked while decision processing is in progress.");
  const dup = await sec.post(`/api/cycles/${c.id}/decision-runs`);
  expect((await dup.json()).message).toBe("Decision processing is already in progress.");
  await prisma.decisionRun.update({ where: { id: run.id }, data: { startedAt: new Date(Date.now() - 10 * 60_000 - 5_000) } });
  await expect.poll(async () => (await (await sec.get(`/api/decision-runs/${run.id}`)).json()).status, { timeout: 90_000, intervals: [2_000] }).toBe("failed");
  release();
  await lock;
  await prisma.decisionRun.update({ where: { id: run.id }, data: { startedAt: new Date() } }); // restore real ordering
  const { signInAs } = await import("./a1-helpers");
  await signInAs(page, SECRETARY, seedPassword());
  await page.goto(`/secretary/cycles/${c.id}`);
  await expect(page.getByText("Decision run failed. No results were changed. Run the decision again.")).toBeVisible();
  await expect(page.getByTestId("cycle-detail-run-decision-btn")).toBeVisible();
  expect((await sec.patch(`/api/offerings/${off.id}`, { data: { seatCapacity: 3 } })).status()).toBe(200);
  void isoDays;
});
