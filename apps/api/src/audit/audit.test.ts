import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, ana, prisma, secretary, startApp, stopApps } from "../../test/helpers";

const root = new URL("../../../../", import.meta.url).pathname;
let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);

describe("audit log API", () => {
  it("AT-056 GET /api/audit-log → items newest first with timestamp, actor {id, name}, actionType, objectType, objectId, summary; 50 per page", async () => {
    const res = await sec.get("/api/audit-log");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 50 });
    expect(res.body.total).toBeGreaterThan(50); // the seed carries more than one page
    expect(res.body.items).toHaveLength(50);
    for (const item of res.body.items) {
      expect(item).toEqual(expect.objectContaining({
        id: expect.any(String), timestamp: expect.any(String), actionType: expect.any(String),
        objectType: expect.any(String), objectId: expect.any(String), summary: expect.any(String),
      }));
      expect(item.actor).toEqual({ id: expect.any(String), name: expect.any(String) });
    }
    const times = res.body.items.map((i: any) => new Date(i.timestamp).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    const page2 = await sec.get("/api/audit-log?page=2");
    expect(page2.body.page).toBe(2);
    expect(page2.body.items.length).toBeGreaterThan(0);
    expect(new Date(page2.body.items[0].timestamp).getTime()).toBeLessThanOrEqual(times[times.length - 1]);
  });

  it("a past-the-end ?page= answers 200 with no items; a page number too large for an offset answers 400 (never 500)", async () => {
    const past = await sec.get("/api/audit-log?page=999999");
    expect(past.status).toBe(200);
    expect(past.body.items).toEqual([]);
    expect(past.body.total).toBeGreaterThan(0);
    const huge = await sec.get("/api/audit-log?page=99999999999999999");
    expect(huge.status).toBe(400);
    expect(huge.body.fieldErrors[0].field).toBe("page");
  });

  it("AT-057 GET /api/audit-log as a Student → 403; with no session → 401", async () => {
    const student = await ana(app);
    const forbidden = await student.get("/api/audit-log");
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe("FORBIDDEN");
    expect(forbidden.raw).not.toContain('"items"');
    expect((await new Client(app).get("/api/audit-log")).status).toBe(401);
  });

  it("AT-071 paging GET /api/audit-log through every page of 3,000+ entries collects exactly `total` items with no duplicates; pageSize=500 is capped at 50", { timeout: 180_000 }, async () => {
    execFileSync("pnpm", ["db:volume"], { cwd: root, stdio: "pipe", env: process.env });
    const total = await prisma.auditLogEntry.count();
    expect(total).toBeGreaterThanOrEqual(3000);

    const capped = await sec.get("/api/audit-log?pageSize=500");
    expect(capped.status).toBe(200);
    expect(capped.body.pageSize).toBe(50);
    expect(capped.body.items).toHaveLength(50);
    expect(capped.body.total).toBe(total);

    const ids = new Set<string>();
    let collected = 0;
    for (let page = 1; page <= Math.ceil(total / 50) + 1; page++) {
      const res = await sec.get(`/api/audit-log?page=${page}&pageSize=500`);
      expect(res.status).toBe(200);
      for (const item of res.body.items) {
        ids.add(item.id);
        collected++;
      }
      if (res.body.items.length === 0) break;
    }
    expect(collected).toBe(total);
    expect(ids.size).toBe(total);
  });
});
