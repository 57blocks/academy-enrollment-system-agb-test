import { loadRootEnv } from "./env";
import { buildApp } from "./app";

loadRootEnv();
const port = Number(process.env.API_PORT ?? process.env.PORT ?? 3001);
const host = process.env.HOST || "127.0.0.1";
const app = await buildApp({ logger: true });
await app.listen({ port, host });

// Close cleanly on SIGTERM/SIGINT: onClose stops the watchdog and in-flight requests finish before the process exits.
let closing = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    app.close().then(
      () => process.exit(0),
      (e) => {
        app.log.error({ err: e }, "shutdown failed");
        process.exit(1);
      },
    );
  });
}
