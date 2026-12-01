import { join } from "node:path";
import { defineConfig } from "vitest/config";
import { databaseFor, root } from "../../../../tools/dev/env";

// Volume / performance / concurrency suite (slow) — run with `pnpm run test:load`.
// Same database conventions as the main suite: the root .env is loaded, the run uses the <name>_test database,
// which the shared global setup migrates and seeds (`pnpm db:fresh`) once before the files run.
export default defineConfig({
  root,
  test: {
    include: ["apps/api/tests/load/**/*.load.ts"],
    exclude: ["**/node_modules/**"],
    globalSetup: [join(root, "apps/api/test/global-setup.ts")],
    setupFiles: [join(root, "apps/api/test/setup.ts")],
    fileParallelism: false, // one shared database
    sequence: { concurrent: false },
    testTimeout: 600_000,
    hookTimeout: 600_000,
    env: {
      DATABASE_URL: databaseFor("test"),
      DEV_SEED_PASSWORD: process.env.DEV_SEED_PASSWORD!,
      APP_ORIGIN: process.env.APP_ORIGIN!,
      SESSION_COOKIE_SECURE: process.env.SESSION_COOKIE_SECURE ?? "false",
      TRUST_PROXY: "false",
    },
  },
});
