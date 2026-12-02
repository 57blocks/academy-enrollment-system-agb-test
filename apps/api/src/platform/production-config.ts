/**
 * A production process must not run with the example/development settings: `.env.example` is the starting point
 * of most deployments, so a value that is only safe on a developer machine has to stop the process, not warn.
 */
export function assertSafeProductionConfig(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== "production") return;
  const problems: string[] = [];
  // The API already sends HSTS in production: a session cookie without Secure would still travel over plain HTTP.
  if (env.SESSION_COOKIE_SECURE !== "true") problems.push("SESSION_COOKIE_SECURE must be true");
  if (!env.APP_ORIGIN) problems.push("APP_ORIGIN must be set to the origin of the web app");
  if (problems.length) {
    throw new Error(`Refusing to start with NODE_ENV=production: ${problems.join("; ")}.`);
  }
}

/** Cookie `Secure` flag: always on in production, otherwise follows SESSION_COOKIE_SECURE. */
export function sessionCookieSecure(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" || env.SESSION_COOKIE_SECURE === "true";
}

/**
 * TRUST_PROXY -> Fastify `trustProxy`. A bare `true` trusts every X-Forwarded-For hop, so any client could pick the IP
 * the login limiter and audit see; the setting must say how many proxies, or which addresses, sit in front of the API.
 */
export function parseTrustProxy(env: NodeJS.ProcessEnv = process.env): false | string[] | ((address: string, hop: number) => boolean) {
  const raw = (env.TRUST_PROXY ?? "").trim();
  if (raw === "" || raw === "false") return false;
  if (/^\d+$/.test(raw)) {
    const hops = Number(raw);
    return (_address, hop) => hop < hops; // same rule as proxy-addr for a number: trust the first N addresses from the socket
  }
  if (raw === "true") throw new Error("TRUST_PROXY=true trusts a client-supplied X-Forwarded-For; set a hop count (e.g. 1) or a comma-separated list of proxy addresses/CIDRs.");
  const list = raw.split(",").map((v) => v.trim()).filter(Boolean);
  if (!list.length || !list.every((v) => /^[0-9a-fA-F:.]+(\/\d{1,3})?$/.test(v))) throw new Error(`TRUST_PROXY must be false, a hop count or a list of proxy addresses/CIDRs, got "${raw}".`);
  return list;
}
