/**
 * A1 acceptance audit — C-034: the database (the product's only dependency) goes down or hangs.
 * The shared database container is not paused: a separate backend is started whose DATABASE_URL points at a
 * TCP proxy owned by this test, and the proxy cuts ("down") or freezes ("stall") the connections.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { createServer, connect, type Server, type Socket } from "node:net";
import { join } from "node:path";
import { expect, seedPassword, SECRETARY, test, uid } from "../fixtures";

const apiDir = join(process.cwd(), "apps", "api");
const requireApi = createRequire(join(apiDir, "package.json"));
const freePort = () => new Promise<number>((resolve) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as any).port; s.close(() => resolve(p)); }); });

type Mode = "up" | "down" | "stall";
class DbProxy {
  mode: Mode = "up";
  private pairs: { a: Socket; b?: Socket }[] = [];
  private server!: Server;
  constructor(private host: string, private port: number) {}
  async listen(): Promise<number> {
    this.server = createServer((a) => {
      if (this.mode === "down") return void a.destroy();
      const pair: { a: Socket; b?: Socket } = { a };
      this.pairs.push(pair);
      a.on("error", () => {});
      a.on("close", () => { pair.b?.destroy(); this.pairs = this.pairs.filter((p) => p !== pair); });
      if (this.mode === "stall") a.pause(); // accepted but never answered until resumed
      this.wire(pair);
    });
    const port = await freePort();
    await new Promise<void>((r) => this.server.listen(port, "127.0.0.1", () => r()));
    return port;
  }
  private wire(pair: { a: Socket; b?: Socket }) {
    const b = connect(this.port, this.host);
    pair.b = b;
    b.on("error", () => {});
    b.on("close", () => pair.a.destroy());
    pair.a.on("data", (d) => b.write(d));
    b.on("data", (d) => pair.a.write(d));
    if (this.mode === "stall") b.pause();
  }
  set(mode: Mode) {
    this.mode = mode;
    for (const p of [...this.pairs]) {
      if (mode === "down") { p.a.destroy(); p.b?.destroy(); }
      else if (mode === "stall") { p.a.pause(); p.b?.pause(); }
      else { p.a.resume(); p.b?.resume(); }
    }
  }
  close() { this.set("down"); this.server?.close(); }
}

let child: ChildProcess | undefined;
let proxy: DbProxy | undefined;
test.afterAll(async () => {
  if (child?.pid && child.exitCode === null) { try { process.kill(child.pid, "SIGKILL"); } catch {} }
  proxy?.close();
});

/** fetch with a client-side deadline; returns the elapsed time, status and body (status 0 = no answer in time). */
async function timed(url: string, init: RequestInit = {}, deadlineMs = 45_000) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(deadlineMs) });
    const text = await res.text();
    return { ms: Date.now() - t0, status: res.status, text, headers: res.headers };
  } catch {
    return { ms: Date.now() - t0, status: 0, text: "", headers: new Headers() };
  }
}

test("A1 C-034 database down / hanging: the API answers 503 with the friendly copy within a bounded time, leaks nothing, writes nothing, and recovers without a restart", async () => {
  test.setTimeout(420_000);
  const db = new URL(process.env.E2E_DATABASE_URL!);
  proxy = new DbProxy(db.hostname, Number(db.port || 5432));
  const proxyPort = await proxy.listen();
  db.hostname = "127.0.0.1";
  db.port = String(proxyPort);

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const origin = process.env.APP_ORIGIN!;
  child = spawn(process.execPath, ["--import", requireApi.resolve("tsx"), "src/server.ts"], {
    cwd: apiDir,
    env: { ...process.env, DATABASE_URL: db.toString(), PORT: String(port), API_PORT: String(port), APP_ORIGIN: origin, TRUST_PROXY: "false", SESSION_COOKIE_SECURE: "false" },
    stdio: "ignore",
  });
  await expect.poll(async () => (await timed(`${base}/health`, {}, 2_000)).status, { timeout: 60_000 }).toBe(200);

  // sign in while the database is up
  const login = await timed(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ email: SECRETARY, password: seedPassword() }) });
  expect(login.status).toBe(200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const auth = { cookie, origin };
  const code = `A1DB${uid().toUpperCase()}`;
  const createDiscipline = () => timed(`${base}/api/disciplines`, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ code, name: `${code} name`, creditValue: 3, prerequisiteIds: [] }) });
  const friendly = { code: "SERVICE_UNAVAILABLE", message: "The service is temporarily unavailable. Try again." };
  const leak = /prisma|postgres|ECONN|P10\d\d|\.ts:|\/Users\/|at \w+ \(/i;
  const observed: Record<string, unknown> = {};

  /* ---------- database down: connections refused / reset ---------- */
  proxy.set("down");
  const hDown = await timed(`${base}/health`);
  const rDown = await timed(`${base}/api/cycles`, { headers: auth });
  const wDown = await createDiscipline();
  const lDown = await timed(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ email: SECRETARY, password: seedPassword() }) });
  observed.down = { health: [hDown.status, hDown.ms], read: [rDown.status, rDown.ms, rDown.text], write: [wDown.status, wDown.ms], login: [lDown.status, lDown.ms] };

  /* ---------- database hanging: TCP open, no bytes answered ---------- */
  proxy.set("up");
  await expect.poll(async () => (await timed(`${base}/api/cycles`, { headers: auth }, 10_000)).status, { timeout: 60_000 }).toBe(200);
  proxy.set("stall");
  const hStall = await timed(`${base}/health`);
  // the first request reuses a pooled connection that was open before the hang (4-minute client cap)
  const rStall = await timed(`${base}/api/cycles`, { headers: auth }, 240_000);
  const wStall = await createDiscipline();
  // how long a hanging read really waits when the client is patient (informative, 3-minute cap)
  const rLong = await timed(`${base}/api/offerings`, { headers: auth }, 180_000);
  observed.stall = { health: [hStall.status, hStall.ms], read: [rStall.status, rStall.ms, rStall.text], write: [wStall.status, wStall.ms, wStall.text], patientRead: [rLong.status, rLong.ms, rLong.text] };

  /* ---------- database back ---------- */
  proxy.set("up");
  const t0 = Date.now();
  await expect.poll(async () => (await timed(`${base}/api/cycles`, { headers: auth }, 10_000)).status, { timeout: 90_000, intervals: [1_000] }).toBe(200);
  observed.recoveryMs = Date.now() - t0;
  const health = await timed(`${base}/health`);
  const relogin = await timed(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ email: SECRETARY, password: seedPassword() }) });
  const list = await timed(`${base}/api/disciplines?pageSize=200`, { headers: auth });
  const stored = JSON.parse(list.text).items.filter((d: any) => d.code === code).length;
  observed.after = { health: health.status, relogin: relogin.status, storedDisciplines: stored, processAlive: child.exitCode === null };
  console.log("C-034 observed", JSON.stringify(observed));

  // the process survives and recovers on its own
  expect(child.exitCode).toBeNull();
  expect(health.status).toBe(200);
  expect(relogin.status).toBe(200);
  // down: fast, friendly 503s, nothing leaked
  expect(hDown.status).toBe(503);
  for (const r of [rDown, wDown, lDown]) {
    expect(r.status, r.text).toBe(503);
    expect(JSON.parse(r.text)).toMatchObject(friendly);
    expect(r.text).not.toMatch(leak);
    expect(r.ms).toBeLessThan(15_000);
  }
  // hanging: the health probe gives up after its 3 s; requests must not hang the client forever
  expect(hStall.status).toBe(503);
  expect(hStall.ms).toBeLessThan(5_000);
  for (const r of [rStall, wStall]) {
    expect(r.status, `answered at all (took ${r.ms} ms)`).toBe(503);
    expect(r.ms, "a hanging database must not hold a request longer than 30 s").toBeLessThan(30_000);
    expect(r.text).not.toMatch(leak);
  }
  // a write refused during the outage was not half-applied, and at most the one accepted write exists
  if (![wDown.status, wStall.status].some((s) => s === 201 || s === 0)) expect(stored).toBe(0);
  else expect(stored).toBeLessThanOrEqual(1);
});
