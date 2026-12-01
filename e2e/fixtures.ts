/**
 * Shared Playwright fixtures. Specs import { test, expect } from "./fixtures" — never from @playwright/test —
 * so the global console-error rule (AT-093) applies to every test.
 *
 * Environment (loaded by playwright.config.ts from the root .env): DEV_SEED_PASSWORD, APP_ORIGIN, baseURL = the web
 * app (its dev server proxies /api to the API). e2e runs against its own database prepared by `db:fresh` (seed accounts).
 */
import { expect, test as base, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { randomUUID } from "node:crypto";

export { expect };

export const SECRETARY = "secretary@example.edu";
export const ANA = "ana@example.edu"; // S001
export const BRUNO = "bruno@example.edu"; // S002
export const CLARA = "clara@example.edu"; // S003
export const uid = () => randomUUID().slice(0, 8);
export const seedPassword = (): string => {
  const v = process.env.DEV_SEED_PASSWORD;
  if (!v) throw new Error("DEV_SEED_PASSWORD must be set (playwright.config.ts loads the root .env)");
  return v;
};

export interface ConsoleErrors {
  /** Everything the page logged with console.error / uncaught exceptions (network "Failed to load resource" lines excluded). */
  list: string[];
  /** Tests that deliberately provoke an error (e.g. a blocked request) declare which messages are expected. */
  allow(pattern: RegExp): void;
  /** Mark what has been logged so far as expected and clear it. */
  acknowledge(): void;
}

export const test = base.extend<{
  consoleErrors: ConsoleErrors;
  apiAs: (email: string) => Promise<APIRequestContext>;
}>({
  // AT-093: any test whose page logs a console error fails — automatically, in every spec.
  consoleErrors: [
    async ({ page }, use) => {
      const list: string[] = [];
      const allowed: RegExp[] = [];
      page.on("console", (msg) => {
        // Browser-generated "Failed to load resource: … 401/404 / net::ERR_*" lines describe HTTP outcomes the specs assert on directly.
        if (msg.type() === "error" && !/^Failed to load resource/.test(msg.text())) list.push(msg.text());
      });
      page.on("pageerror", (err) => list.push(`uncaught: ${err.message}`));
      await use({
        list,
        allow: (p) => void allowed.push(p),
        acknowledge: () => void list.splice(0),
      });
      const unexpected = list.filter((m) => !allowed.some((p) => p.test(m)));
      if (unexpected.length) throw new Error(`The page logged console errors:\n${unexpected.map((m) => `  - ${m}`).join("\n")}`);
    },
    { auto: true },
  ],

  /** An API request context signed in as `email` (real login, session cookie kept in the context). */
  apiAs: async ({ playwright, baseURL }, use) => {
    const contexts: APIRequestContext[] = [];
    await use(async (email) => {
      const origin = process.env.APP_ORIGIN ?? new URL(baseURL!).origin;
      const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: origin } });
      contexts.push(ctx);
      const res = await ctx.post("/api/auth/login", { data: { email, password: seedPassword() } });
      expect(res.ok(), `login ${email}: ${res.status()}`).toBe(true);
      return ctx;
    });
    await Promise.all(contexts.map((c) => c.dispose()));
  },
});

/** Sign in through the real Sign In form. */
export async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.getByTestId("sign-in-email-input").fill(email);
  await page.getByTestId("sign-in-password-input").fill(seedPassword());
  await page.getByTestId("sign-in-sign-in-btn").click();
  await page.waitForURL(/\/(secretary|student)\//);
}

/** Every item of a paginated list endpoint (pageSize 50). */
export async function listAll<T = any>(api: APIRequestContext, path: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const res = await api.get(`${path}${sep}page=${page}&pageSize=50`);
    expect(res.ok(), `${path} page ${page}`).toBe(true);
    const body = await res.json();
    out.push(...body.items);
    if (out.length >= body.total || body.items.length === 0) return out;
  }
}

/** Fulfil an /api request with JSON. */
export const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

export const USERS = {
  secretary: { id: "SEC001", name: "Marta Silva", email: SECRETARY, role: "secretary" },
  student: { id: "S001", name: "Ana Costa", email: ANA, role: "student" },
} as const;

/**
 * Stub the whole /api surface of a page ("blocks our own backend": these specs check rendering only).
 * `routes` maps "METHOD /path" (exact pathname) to a response body or a function; /api/auth/me answers for `role`.
 */
export async function stubApi(
  page: Page,
  role: keyof typeof USERS,
  routes: Record<string, unknown | ((route: Route) => unknown)> = {},
) {
  // Only the API: a "**/api/**" glob would also catch the dev server's own module files (app/api/*.ts).
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const url = new URL(route.request().url());
    const key = `${route.request().method()} ${url.pathname}`;
    if (key === "GET /api/auth/me") return json(route, { user: USERS[role] });
    if (key in routes) {
      const value = routes[key];
      const body = typeof value === "function" ? (value as (r: Route) => unknown)(route) : value;
      if (body === undefined) return; // the handler fulfilled the route itself
      return json(route, body);
    }
    return json(route, { code: "NOT_FOUND", message: "not stubbed" }, 404);
  });
}

export const page1 = (items: unknown[], total = items.length) => ({ items, page: 1, pageSize: 50, total });

/**
 * Pick an option of a native <select>. A string is a discipline code and must match the whole code
 * (options read "CODE — name"), so "CS30" never selects "CS301"; a RegExp is matched as given.
 */
export async function selectByText(page: Page, testId: string, text: string | RegExp) {
  const select = page.getByTestId(testId);
  const pattern = typeof text === "string" ? new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+—`) : text;
  const value = await select.locator("option", { hasText: pattern }).first().getAttribute("value");
  expect(value, `${testId} has an option matching ${pattern}`).not.toBeNull();
  await select.selectOption(value!);
  // the option is really selected (the prerequisites picker is a multi-select, so toHaveValue does not apply)
  await expect.poll(() => select.evaluate((el, v) => Array.from((el as HTMLSelectElement).selectedOptions).some((o) => o.value === v), value!)).toBe(true);
}

export async function expectToast(page: Page, text: string) {
  await expect(page.getByTestId("app-toast")).toContainText(text);
}

/** datetime-local value for `offsetDays` from now. */
export const localDateTime = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 16);
