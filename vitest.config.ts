import { defineConfig } from "vitest/config";
import { databaseFor } from "./tools/dev/env";

// Unit + integration tests: the root .env is loaded here, and the tests run against their own database (<name>_test).
export default defineConfig({
  test: {
    include: ["apps/api/**/*.test.ts", "apps/web/app/**/*.test.ts", "packages/**/*.test.ts"],
    exclude: ["**/node_modules/**", "e2e/**"],
    globalSetup: ["apps/api/test/global-setup.ts"],
    setupFiles: ["apps/api/test/setup.ts"],
    fileParallelism: false, // one shared database (data-layer §8)
    testTimeout: 60_000,
    hookTimeout: 120_000,
    env: {
      DATABASE_URL: databaseFor("test"),
      DEV_SEED_PASSWORD: process.env.DEV_SEED_PASSWORD!,
      APP_ORIGIN: process.env.APP_ORIGIN!,
      SESSION_COOKIE_SECURE: process.env.SESSION_COOKIE_SECURE ?? "false",
      TRUST_PROXY: "false",
    },
    coverage: { provider: "v8", thresholds: { lines: 80 } },
  },
});
