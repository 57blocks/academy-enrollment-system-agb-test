// Per-file setup: the variables (DATABASE_URL of the _test database, DEV_SEED_PASSWORD, APP_ORIGIN, …) come from
// vitest.config.ts, which loads the root .env — nothing falls back to localhost defaults here.
import { afterAll } from "vitest";

afterAll(async () => {
  const { prisma } = await import("../src/platform/db");
  await prisma.$disconnect();
});
