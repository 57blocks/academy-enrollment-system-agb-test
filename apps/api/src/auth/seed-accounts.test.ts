import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, prisma, startApp, stopApps, uid } from "../../test/helpers";

const root = new URL("../../../../", import.meta.url).pathname;
let app: FastifyInstance;
beforeAll(async () => {
  app = await startApp();
});
afterAll(stopApps);

const seedCli = (file: string) =>
  spawnSync("pnpm", ["--filter", "api", "seed", file], { cwd: root, env: process.env, encoding: "utf8" });
/** One account per line so the "line number" in an error is unambiguous. */
const writeAccounts = (lines: object[]) => {
  const dir = mkdtempSync(join(tmpdir(), "agb-seed-"));
  const file = join(dir, "accounts.json");
  writeFileSync(file, `[\n${lines.map((l) => JSON.stringify(l)).join(",\n")}\n]\n`);
  return file;
};

describe("seed accounts CLI", () => {
  it("AT-092 pnpm --filter api seed <file> creates accounts that can sign in; a second run reports created 0; an invalid role line aborts with its line number", { timeout: 180_000 }, async () => {
    const tag = uid();
    const password = `Pw-${uid()}-${uid()}`;
    const accounts = [
      { id: `SD${tag}`.toUpperCase(), name: "Seeded Student", email: `student-${tag}@seed.example`, role: "student", password },
      { id: `SS${tag}`.toUpperCase(), name: "Seeded Secretary", email: `secretary-${tag}@seed.example`, role: "secretary", password },
    ];
    const file = writeAccounts(accounts);

    const first = seedCli(file);
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toMatch(/created 2, skipped 0/);
    expect(first.stdout + first.stderr).not.toContain(password); // passwords are never printed
    const stored = await prisma.user.findUniqueOrThrow({ where: { email: accounts[0].email } });
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    for (const a of accounts) {
      const res = await new Client(app).post("/api/auth/login", { email: a.email, password });
      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe(a.role);
    }

    const second = seedCli(file);
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toMatch(/created 0, skipped 2/);

    const bad = writeAccounts([
      { id: `OK${tag}`.toUpperCase(), name: "Valid", email: `valid-${tag}@seed.example`, role: "student", password },
      { id: `BAD${tag}`.toUpperCase(), name: "Invalid role", email: `bad-${tag}@seed.example`, role: "janitor", password },
    ]);
    const aborted = seedCli(bad);
    expect(aborted.status).not.toBe(0);
    expect(aborted.stdout + aborted.stderr).toMatch(/line\s*3\b/i); // `[` is line 1, the valid entry line 2, the invalid role line 3
    expect(await prisma.user.count({ where: { email: { in: [`valid-${tag}@seed.example`, `bad-${tag}@seed.example`] } } })).toBe(0); // nothing from that file is written
  });

  it("a null entry, a duplicate id, or an id/email that belongs to another account aborts with a line number and writes nothing", { timeout: 180_000 }, async () => {
    const tag = uid();
    const password = `Pw-${uid()}-${uid()}`;
    const acct = (id: string, email: string, name = "N") => ({ id: id.toUpperCase(), name, email, role: "student", password });

    const withNull = seedCli(writeAccounts([null as unknown as object, acct(`N${tag}`, `n-${tag}@seed.example`)]));
    expect(withNull.status).not.toBe(0);
    expect(withNull.stderr).toMatch(/line 2: entry must be an object/);
    expect(withNull.stderr).not.toMatch(/TypeError/);

    const dupId = seedCli(writeAccounts([acct(`D${tag}`, `d1-${tag}@seed.example`), acct(`D${tag}`, `d2-${tag}@seed.example`)]));
    expect(dupId.status).not.toBe(0);
    expect(dupId.stderr).toMatch(/line 3: duplicate id/);
    expect(await prisma.user.count({ where: { email: { startsWith: `d1-${tag}` } } })).toBe(0);

    const first = seedCli(writeAccounts([acct(`E${tag}`, `e-${tag}@seed.example`)]));
    expect(first.status, first.stderr).toBe(0);
    const clash = seedCli(writeAccounts([acct(`F${tag}`, `f-${tag}@seed.example`), acct(`G${tag}`, `e-${tag}@seed.example`)])); // email taken by E…
    expect(clash.status).not.toBe(0);
    expect(clash.stderr).toMatch(/line 3: .*different account/);
    expect(await prisma.user.count({ where: { id: `F${tag}`.toUpperCase() } })).toBe(0);

    // the line comes from the "id" key, not from any other text that happens to contain the id
    const id = `H${tag}`.toUpperCase();
    const anchored = seedCli(writeAccounts([{ ...acct(`I${tag}`, `i-${tag}@seed.example`), name: id }, { ...acct(id, `h-${tag}@seed.example`), role: "janitor" }]));
    expect(anchored.stderr).toMatch(/line 3\b/);
  });

  it("in a pretty-printed file the reported line is the line of the offending entry's \"id\" key", { timeout: 180_000 }, async () => {
    const tag = uid();
    const password = `Pw-${uid()}-${uid()}`;
    const badId = `PB${tag}`.toUpperCase();
    const entries = [
      { id: `PA${tag}`.toUpperCase(), name: "Valid", email: `pa-${tag}@seed.example`, role: "student", password },
      { id: badId, name: "Invalid role", email: `pb-${tag}@seed.example`, role: "janitor", password },
    ];
    const dir = mkdtempSync(join(tmpdir(), "agb-seed-"));
    const file = join(dir, "accounts.json");
    const text = `${JSON.stringify(entries, null, 2)}\n`;
    writeFileSync(file, text);
    const expectedLine = text.split("\n").findIndex((l) => l.includes(`"id": "${badId}"`)) + 1;
    expect(expectedLine).toBeGreaterThan(3); // multi-line layout: not the "one entry per line" position
    const res = seedCli(file);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(new RegExp(`line ${expectedLine}\\b`));
  });

  it("accepts a path relative to the directory the command was run from (the repository root)", { timeout: 180_000 }, async () => {
    const tag = uid();
    const password = `Pw-${uid()}-${uid()}`;
    const dir = mkdtempSync(join(root, "seed", ".tmp-"));
    const file = join(dir, "accounts.json");
    writeFileSync(file, `[\n${JSON.stringify({ id: `RL${tag}`.toUpperCase(), name: "Relative", email: `rl-${tag}@seed.example`, role: "student", password })}\n]\n`);
    try {
      const res = seedCli(relative(root, file)); // e.g. seed/.tmp-xxxx/accounts.json, run from the repository root
      expect(res.status, res.stderr).toBe(0);
      expect(res.stdout).toMatch(/created 1, skipped 0/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
