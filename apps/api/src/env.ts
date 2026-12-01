import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Load the root .env without overriding variables that are already set (tests and agb runs set their own). */
export function loadRootEnv(): void {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const file = join(dir, ".env");
    if (existsSync(file) && existsSync(join(dir, "pnpm-workspace.yaml"))) {
      process.loadEnvFile(file);
      return;
    }
    dir = dirname(dir);
  }
}
