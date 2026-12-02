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
