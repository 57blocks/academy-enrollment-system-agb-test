import { loadRootEnv } from "./env";
import { buildApp } from "./app";

loadRootEnv();
const port = Number(process.env.API_PORT ?? process.env.PORT ?? 3001);
const app = await buildApp({ logger: true });
await app.listen({ port, host: "127.0.0.1" });
