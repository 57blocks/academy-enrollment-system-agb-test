import { execFileSync } from "node:child_process";
import { connect } from "node:net";
import { databaseFor, root } from "../../../tools/dev/env";

const MESSAGE = "Database not reachable — run `docker compose up -d db` first.";

function reachable(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: 3000 });
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => (socket.destroy(), resolve(false)));
  });
}

/** Fails once with a clear message, then prepares the test database (migrate + seed). */
export default async function setup() {
  const url = new URL(process.env.DATABASE_URL!);
  const host = url.hostname.replace(/^\[|\]$/g, ""); // URL keeps the brackets of an IPv6 host
  if (!(await reachable(host, Number(url.port || 5432)))) throw new Error(MESSAGE);
  try {
    execFileSync("pnpm", ["db:fresh"], { cwd: root, env: { ...process.env, DATABASE_URL: databaseFor("test") }, stdio: "pipe" });
  } catch (e) {
    throw new Error(`pnpm db:fresh failed:\n${(e as { stderr?: Buffer }).stderr?.toString() ?? e}`);
  }
}
