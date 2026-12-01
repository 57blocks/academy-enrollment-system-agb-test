/**
 * Shared helpers for the load suite (volume, perf, concurrency). Builds on apps/api/test/helpers.ts.
 *
 * Thresholds:
 *  - ROWS = 10 000 rows in the main table of every list endpoint (task default; the PRD gives no list volume).
 *  - PILOT = Q-005 pilot scale for one cycle: ~1 000 students, ~100 offerings, ~5 000 applications.
 *  - P95_MS = 1 000 ms per request (task default; the PRD gives no response-time target).
 *  - DECISION_RUN_MS = 5 minutes (PRD NFR "Decision run should complete in under 5 minutes for the pilot dataset").
 */
import { expect } from "vitest";
import type { Client, Res } from "../../test/helpers";

export const ROWS = 10_000;
export const PILOT = { students: 1_000, offerings: 100, applications: 5_000 } as const;
export const P95_MS = 1_000;
export const DECISION_RUN_MS = 5 * 60_000;
export const PAGE_SIZE = 50;

/** Rounds of a repeated case: N at most, fewer when the orchestrator sets TEST_ROUNDS. */
export const roundsOf = (n: number): number => Math.min(n, Number(process.env.TEST_ROUNDS) || n);

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const jitter = (maxMs = 15) => sleep(Math.floor(Math.random() * maxMs));
/** Fire `fn` after a random 0..maxMs delay (concurrency rounds). */
export const jittered = <T>(fn: () => Promise<T>, maxMs = 15): Promise<T> => jitter(maxMs).then(fn);

export function p95(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
}

/** 3 warm-up calls, then 20 sequential timed calls; every call must answer 200. Returns the p95 in ms. */
export async function measureP95(call: () => Promise<Res>, warmup = 3, samples = 20): Promise<{ p95: number; max: number; all: number[] }> {
  for (let i = 0; i < warmup; i++) {
    const r = await call();
    expect(r.status, `warm-up: ${r.raw.slice(0, 300)}`).toBe(200);
  }
  const all: number[] = [];
  for (let i = 0; i < samples; i++) {
    const t = performance.now();
    const r = await call();
    all.push(performance.now() - t);
    expect(r.status, `sample: ${r.raw.slice(0, 300)}`).toBe(200);
  }
  return { p95: p95(all), max: Math.max(...all), all };
}

export interface PageBody<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Walks `url` page by page (pageSize 50) until a short page; checks that every page reports the same total. */
export async function walkPages<T>(client: Client, url: string): Promise<{ items: T[]; total: number; pages: T[][] }> {
  const sep = url.includes("?") ? "&" : "?";
  const pages: T[][] = [];
  let total = -1;
  for (let page = 1; ; page++) {
    const res = await client.get<PageBody<T>>(`${url}${sep}page=${page}&pageSize=${PAGE_SIZE}`);
    expect(res.status, `${url} page ${page}: ${res.raw.slice(0, 300)}`).toBe(200);
    expect(res.body.page).toBe(page);
    expect(res.body.pageSize).toBe(PAGE_SIZE);
    if (total === -1) total = res.body.total;
    expect(res.body.total, `${url}: total changed on page ${page}`).toBe(total);
    pages.push(res.body.items);
    if (res.body.items.length < PAGE_SIZE) break;
    if (page > Math.ceil(total / PAGE_SIZE) + 1) throw new Error(`${url}: more pages than total ${total} allows`);
  }
  // one page past the end is empty
  const after = await client.get<PageBody<T>>(`${url}${sep}page=${pages.length + 1}&pageSize=${PAGE_SIZE}`);
  expect(after.status).toBe(200);
  expect(after.body.items).toEqual([]);
  return { items: pages.flat(), total, pages };
}

/** Every page except the last is full; ids are unique across pages (no duplicates, no gaps when the sum matches). */
export function expectCleanPaging<T>(pages: T[][], key: (t: T) => string, total: number): void {
  pages.slice(0, -1).forEach((p, i) => expect(p.length, `page ${i + 1} not full`).toBe(PAGE_SIZE));
  const all = pages.flat();
  expect(all.length, "sum of page sizes = total").toBe(total);
  const ids = all.map(key);
  expect(new Set(ids).size, "an item appears on two pages").toBe(ids.length);
}

/** Asserts the list is ordered by `cmp` (non-decreasing). Reports the first offending neighbour pair. */
export function expectSorted<T>(items: T[], cmp: (a: T, b: T) => number, label: string): void {
  for (let i = 1; i < items.length; i++) {
    if (cmp(items[i - 1], items[i]) > 0) {
      throw new Error(`${label}: items ${i - 1} and ${i} out of order: ${JSON.stringify(items[i - 1])} / ${JSON.stringify(items[i])}`);
    }
  }
}

export const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Insert in chunks so one createMany never carries too many bind parameters. */
export async function inChunks<T>(rows: T[], size: number, insert: (chunk: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
}

export const no5xx = (responses: Res[], label: string) => {
  for (const r of responses) expect(r.status, `${label}: ${r.raw.slice(0, 300)}`).toBeLessThan(500);
};
