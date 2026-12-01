import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
});
