import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import argon2 from "argon2";
import { loadRootEnv } from "../env";

loadRootEnv();
const { prisma } = await import("../platform/db");

interface Entry { id: string; name: string; email: string; role: string; password: string }

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// `pnpm --filter api seed <file>` runs inside apps/api; resolve a relative path from where the operator ran it (INIT_CWD).
const arg = process.argv[2];
const file = arg ? resolve(process.env.INIT_CWD ?? process.cwd(), arg) : undefined;
if (!file) fail("Usage: pnpm --filter api seed <accounts.json>");
const text = readFileSync(file!, "utf8");
const lines = text.split("\n");
const lineOf = (entry: Entry, index: number, occurrence: number): number => {
  // 1-based line where the entry starts: the line holding its "id" key (one entry per line is the documented layout)
  if (typeof entry.id !== "string") return index + 2;
  const key = new RegExp(`"id"\\s*:\\s*${JSON.stringify(entry.id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  const hits = lines.flatMap((l, n) => (key.test(l) ? [n] : []));
  return hits.length > occurrence ? hits[occurrence] + 1 : index + 2; // the n-th entry with a repeated id sits on the n-th such line
};

let entries: Entry[];
try {
  entries = JSON.parse(text);
  if (!Array.isArray(entries)) throw new Error("not an array");
} catch (e) {
  fail(`Invalid accounts file: ${(e as Error).message}`);
}

const seenEmails = new Set<string>();
const seenIds = new Set<string>();
const lineNo = new Map<Entry, number>();
const occurrences = new Map<string, number>();
entries!.forEach((e, i) => {
  if (!e || typeof e !== "object" || Array.isArray(e)) fail(`line ${i + 2}: entry must be an object`);
  const seen = typeof e.id === "string" ? (occurrences.get(e.id) ?? 0) : 0;
  if (typeof e.id === "string") occurrences.set(e.id, seen + 1);
  const line = lineOf(e, i, seen);
  lineNo.set(e, line);
  for (const f of ["id", "name", "email", "role", "password"] as const) {
    if (typeof e[f] !== "string" || !e[f]) fail(`line ${line}: missing ${f}`);
  }
  if (e.role !== "student" && e.role !== "secretary") fail(`line ${line}: invalid role "${e.role}" (use student or secretary)`);
  const email = e.email.trim().toLowerCase();
  if (seenEmails.has(email)) fail(`line ${line}: duplicate email ${email} in this file`);
  seenEmails.add(email);
  if (seenIds.has(e.id)) fail(`line ${line}: duplicate id ${e.id} in this file`);
  seenIds.add(e.id);
});

// An account that already exists is fine only if it is the same one (same id and email); anything else is a conflict.
const existing = new Set<Entry>();
for (const e of entries!) {
  const email = e.email.trim().toLowerCase();
  const rows = await prisma.user.findMany({ where: { OR: [{ email }, { id: e.id }] } });
  if (rows.length === 0) continue;
  if (rows.length === 1 && rows[0].id === e.id && rows[0].email === email) existing.add(e);
  else fail(`line ${lineNo.get(e)}: id ${e.id} or email ${email} already belongs to a different account`);
}

let created = 0;
let skipped = 0;
for (const e of entries!) {
  const email = e.email.trim().toLowerCase();
  if (existing.has(e)) {
    skipped++;
    continue;
  }
  await prisma.user.create({
    data: { id: e.id, name: e.name, email, role: e.role as "student" | "secretary", passwordHash: await argon2.hash(e.password, { type: argon2.argon2id }) },
  });
  created++;
}
console.log(`created ${created}, skipped ${skipped}`);
await prisma.$disconnect();
