/**
 * Helpers for the A1 acceptance-audit specs. Data is created only through the product's own write API
 * and the project's account-import script (`pnpm --filter api seed <file>`, the Q-002 provisioning path).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { APIRequestContext, Page, PlaywrightWorkerArgs } from "@playwright/test";
import { expect, SECRETARY, seedPassword, uid } from "../fixtures";

export const NEW_PASSWORD = "a1-verified-pass";

export interface NewStudent { id: string; name: string; email: string }

/** Import brand-new student accounts (not in the seed) with the project's account-import script. */
export function importStudents(count: number): NewStudent[] {
  const tag = uid().toUpperCase();
  const students = Array.from({ length: count }, (_, i) => ({
    id: `A1V${tag}${i}`,
    name: `A1 Verified ${tag} ${i}`,
    email: `a1v-${tag.toLowerCase()}-${i}@example.edu`,
  }));
  const dir = mkdtempSync(join(tmpdir(), "a1-accounts-"));
  const file = join(dir, "accounts.json");
  writeFileSync(file, `[\n${students.map((s) => JSON.stringify({ ...s, role: "student", password: NEW_PASSWORD })).join(",\n")}\n]\n`);
  execFileSync("pnpm", ["--filter", "api", "seed", file], {
    env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL },
    stdio: "pipe",
  });
  return students;
}

type Playwright = PlaywrightWorkerArgs["playwright"];

/** An API context signed in through the real login endpoint. */
export async function apiLogin(playwright: Playwright, baseURL: string, email: string, password: string): Promise<APIRequestContext> {
  const origin = process.env.APP_ORIGIN ?? new URL(baseURL).origin;
  const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: origin } });
  const res = await ctx.post("/api/auth/login", { data: { email, password } });
  expect(res.ok(), `login ${email}: ${res.status()}`).toBe(true);
  return ctx;
}

export const secretaryApi = (playwright: Playwright, baseURL: string) => apiLogin(playwright, baseURL, SECRETARY, seedPassword());

/** Sign in through the Sign In page with any account. */
export async function signInAs(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email-input").fill(email);
  await page.getByTestId("sign-in-password-input").fill(password);
  await page.getByTestId("sign-in-sign-in-btn").click();
  await page.waitForURL(/\/(secretary|student)\//);
}

export const isoDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

export async function ok<T = any>(res: Promise<import("@playwright/test").APIResponse>, what: string): Promise<T> {
  const r = await res;
  expect(r.ok(), `${what}: ${r.status()} ${await r.text()}`).toBe(true);
  return r.json();
}

/** Discipline (+ optional prerequisites), returns id. */
export async function createDiscipline(sec: APIRequestContext, code: string, prerequisiteIds: string[] = []) {
  return ok<{ id: string; code: string }>(sec.post("/api/disciplines", { data: { code, name: `${code} name`, creditValue: 3, prerequisiteIds } }), `create discipline ${code}`);
}

export async function createOffering(sec: APIRequestContext, disciplineId: string, academicPeriod: string, seatCapacity: number, sectionCode = "A") {
  return ok<{ id: string }>(sec.post("/api/offerings", { data: { disciplineId, academicPeriod, sectionCode, seatCapacity } }), `create offering ${academicPeriod}`);
}

export async function createCycle(sec: APIRequestContext, academicPeriod: string, cycleNumber = 1, open = true) {
  const c = await ok<{ id: string }>(sec.post("/api/cycles", { data: { cycleNumber, academicPeriod, applicationStartAt: isoDays(-1), applicationEndAt: isoDays(10) } }), "create cycle");
  if (open) await ok(sec.patch(`/api/cycles/${c.id}/status`, { data: { status: "open_for_applications" } }), "open cycle");
  return c;
}

export async function setProfile(sec: APIRequestContext, studentId: string, completedCredits: number | null, gradeAverage: number | null, completedDisciplineIds: string[]) {
  return ok(sec.put(`/api/students/${studentId}/academic-profile`, { data: { completedCredits, gradeAverage, completedDisciplineIds } }), `profile ${studentId}`);
}

/** Close the cycle, run the decision and wait until it is no longer processing. */
export async function closeAndRun(sec: APIRequestContext, cycleId: string) {
  await ok(sec.patch(`/api/cycles/${cycleId}/status`, { data: { status: "closed" } }), "close cycle");
  await ok(sec.post(`/api/cycles/${cycleId}/decision-runs`), "run decision");
  await expect.poll(async () => (await (await sec.get(`/api/cycles/${cycleId}`)).json()).status, { timeout: 30_000 }).toBe("closed");
}
