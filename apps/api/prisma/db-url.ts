/** Shared by db:fresh and db:volume: which database, and the guard against wiping a real one. */
import { loadRootEnv } from "../src/env";

loadRootEnv();
export const DEFAULT_SEED_PASSWORD = "dev-password-1";
export const seedPassword = () => process.env.DEV_SEED_PASSWORD || DEFAULT_SEED_PASSWORD;

export function databaseUrl(): URL {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set (copy .env.example to .env).");
  return new URL(raw);
}
export const databaseName = (u: URL) => decodeURIComponent(u.pathname.replace(/^\//, ""));

/** Only throw-away databases may be wiped: names ending in _dev, _test, _e2e or _agb. */
export function assertDisposable(name: string): void {
  if (!/_(dev|test|e2e|agb)$/.test(name)) {
    throw new Error(`Refusing to reset database "${name}": db:fresh only wipes databases whose name ends in _dev, _test, _e2e or _agb.`);
  }
}
