/** DEC-014: HSTS is sent only in production; the other security headers are always on. */
import { afterEach, describe, expect, it } from "vitest";
import { Client, startApp, stopApps } from "../../test/helpers";

const original = { nodeEnv: process.env.NODE_ENV, secure: process.env.SESSION_COOKIE_SECURE };
const restore = (key: string, value: string | undefined) => {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
};
afterEach(async () => {
  await stopApps();
  restore("NODE_ENV", original.nodeEnv);
  restore("SESSION_COOKIE_SECURE", original.secure);
});

describe("security headers", () => {
  it("sends Strict-Transport-Security when NODE_ENV is production", async () => {
    process.env.NODE_ENV = "production";
    process.env.SESSION_COOKIE_SECURE = "true"; // production refuses to start otherwise
    const app = await startApp();
    const res = await new Client(app).get("/health");
    expect(res.headers["strict-transport-security"]).toMatch(/max-age=\d+/);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("does not send Strict-Transport-Security outside production", async () => {
    process.env.NODE_ENV = "development";
    const app = await startApp();
    const res = await new Client(app).get("/health");
    expect(res.headers["strict-transport-security"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
});
