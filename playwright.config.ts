import { defineConfig } from "@playwright/test";
import { databaseFor } from "./tools/dev/env";

const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiPort = Number(process.env.API_PORT ?? 3001);
const origin = `http://127.0.0.1:${webPort}`;
process.env.APP_ORIGIN = origin; // the API's CSRF check and the specs' API clients use the web origin

// e2e runs against its own database (<name>_e2e), reset and seeded by globalSetup (db:fresh).
const databaseUrl = databaseFor("e2e");
process.env.E2E_DATABASE_URL = databaseUrl;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1, // one shared database: specs run in order
  fullyParallel: false,
  reporter: [["list"]],
  use: { baseURL: origin, trace: "retain-on-failure" },
  webServer: [
    {
      // the e2e database is reset (migrate, wipe, seed) before the API starts
      command: "pnpm db:fresh && pnpm --filter api start",
      url: `http://127.0.0.1:${apiPort}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { DATABASE_URL: databaseUrl, PORT: String(apiPort), API_PORT: String(apiPort), APP_ORIGIN: origin, TRUST_PROXY: "false", SESSION_COOKIE_SECURE: "false" },
    },
    {
      command: `pnpm --filter web dev --port ${webPort} --strictPort`,
      url: origin,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { API_PORT: String(apiPort), WEB_PORT: String(webPort) },
    },
  ],
});
