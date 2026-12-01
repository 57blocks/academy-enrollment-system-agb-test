import { readFileSync } from "node:fs";
import argon2 from "argon2";
import { loadRootEnv } from "../env";

loadRootEnv();
const { prisma } = await import("../platform/db");

interface Entry { id: string; name: string; email: string; role: string; password: string }

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const file = process.argv[2];
if (!file) fail("Usage: pnpm --filter api seed <accounts.json>");
const text = readFileSync(file, "utf8");
const lines = text.split("\n");
const lineOf = (entry: Entry, index: number): number => {
  // 1-based line where the entry starts: the line containing its id (one entry per line is the documented layout)
  const i = lines.findIndex((l) => l.includes(JSON.stringify(entry.id)));
  return i >= 0 ? i + 1 : index + 2;
};

let entries: Entry[];
try {
  entries = JSON.parse(text);
  if (!Array.isArray(entries)) throw new Error("not an array");
} catch (e) {
  fail(`Invalid accounts file: ${(e as Error).message}`);
}

const seenEmails = new Set<string>();
entries!.forEach((e, i) => {
  const line = lineOf(e, i);
  if (!e || typeof e !== "object") fail(`line ${line}: entry must be an object`);
  for (const f of ["id", "name", "email", "role", "password"] as const) {
    if (typeof e[f] !== "string" || !e[f]) fail(`line ${line}: missing ${f}`);
  }
  if (e.role !== "student" && e.role !== "secretary") fail(`line ${line}: invalid role "${e.role}" (use student or secretary)`);
  const email = e.email.trim().toLowerCase();
  if (seenEmails.has(email)) fail(`line ${line}: duplicate email ${email} in this file`);
  seenEmails.add(email);
});

let created = 0;
let skipped = 0;
for (const e of entries!) {
  const email = e.email.trim().toLowerCase();
  if (await prisma.user.findFirst({ where: { OR: [{ email }, { id: e.id }] } })) {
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
