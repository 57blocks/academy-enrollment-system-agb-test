import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import cookie from "@fastify/cookie";
import { loadRootEnv } from "./env";
import { installErrorHandler } from "./platform/error-handler";
import { assertSafeProductionConfig, parseTrustProxy } from "./platform/production-config";
import { installInputGuard, installRequestDeadline } from "./platform/request-guards";
import { registerSecurity } from "./platform/security";
import { LoginLimiter } from "./auth/login-limiter";
import { allocate as realAllocate } from "./enrollment/decision-engine";
import { runDecisionWatchdog } from "./enrollment/decision.service";

export interface AppOptions {
  /** Time source for login rate-limit windows. */
  clock?: () => Date;
  /** Replaces the decision engine (fault injection in tests). */
  allocate?: typeof realAllocate;
  /** Delay before the async decision job starts (tests observe `processing`). */
  decisionJobDelayMs?: number;
  /** Connection string for the health probe's own Prisma client (simulates a stopped database). */
  databaseUrl?: string;
  logger?: boolean;
}

declare module "fastify" {
  interface FastifyInstance {
    appOptions: Required<Pick<AppOptions, "clock" | "allocate" | "decisionJobDelayMs">> & AppOptions;
    loginLimiter: LoginLimiter;
  }
}

/** Every apps/api/src/<domain>/<name>.routes.ts is registered here; domain tasks never edit this file. */
async function routeFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  for (const domain of readdirSync(root)) {
    const dir = join(root, domain);
    if (!statSync(dir).isDirectory()) continue;
    for (const file of readdirSync(dir).sort()) if (file.endsWith(".routes.ts") || file.endsWith(".routes.js")) out.push(join(dir, file));
  }
  return out;
}

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  loadRootEnv();
  assertSafeProductionConfig();
  const trustProxy = parseTrustProxy();
  const serverOptions: FastifyServerOptions = { logger: options.logger ?? false, trustProxy, bodyLimit: 1_048_576 };
  const app = Fastify(serverOptions);

  const opts = { clock: () => new Date(), allocate: realAllocate, decisionJobDelayMs: 0, ...options };
  app.decorate("appOptions", opts);
  app.decorate("loginLimiter", new LoginLimiter(opts.clock));

  installErrorHandler(app);
  installRequestDeadline(app);
  installInputGuard(app);
  await app.register(cookie);
  await registerSecurity(app);

  const root = dirname(fileURLToPath(import.meta.url));
  for (const file of await routeFiles(root)) {
    const mod = await import(/* @vite-ignore */ pathToFileURL(file).href);
    await app.register(mod.default);
  }

  // Restart recovery and the 10-minute watchdog (DEC-008, CON-002).
  let timer: NodeJS.Timeout | undefined;
  app.addHook("onReady", async () => {
    await runDecisionWatchdog(opts.clock()).catch((e) => app.log.error({ err: e }, "watchdog failed at startup"));
    timer = setInterval(() => void runDecisionWatchdog(opts.clock()).catch((e) => app.log.error({ err: e }, "watchdog tick failed")), 60_000);
    timer.unref();
  });
  app.addHook("onClose", async () => timer && clearInterval(timer));
  return app;
}
