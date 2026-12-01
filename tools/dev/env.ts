/** Shared by vitest.config.ts and playwright.config.ts: root .env, derived database names, default dev password. */
import { existsSync } from "node:fs";
import { join } from "node:path";

export const root = join(import.meta.dirname, "..", "..");
if (existsSync(join(root, ".env"))) process.loadEnvFile(join(root, ".env"));
process.env.DEV_SEED_PASSWORD ||= "dev-password-1";
process.env.DATABASE_URL ||= "postgresql://postgres:postgres@127.0.0.1:5432/enrollment_dev";
process.env.APP_ORIGIN ||= "http://127.0.0.1:5173";

/** The same connection string with the database name's `_dev` suffix replaced (tests, e2e and agb runs never touch the dev database). */
export function databaseFor(suffix: "test" | "e2e"): string {
  const url = new URL(process.env.DATABASE_URL!);
  const name = decodeURIComponent(url.pathname.slice(1)).replace(/_(dev|test|e2e|agb)$/, "");
  url.pathname = `/${name}_${suffix}`;
  return url.toString();
}
