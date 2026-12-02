import { describe, expect, it } from "vitest";
import { LoginLimiter } from "./login-limiter";

describe("LoginLimiter memory", () => {
  it("drops keys that were never retried once their window has passed", () => {
    let now = new Date("2026-01-01T00:00:00Z").getTime();
    const limiter = new LoginLimiter(() => new Date(now));
    for (let i = 0; i < 1000; i++) limiter.recordFailure(`nobody${i}@example.edu`, `10.0.${Math.floor(i / 250)}.${i % 250}`);
    expect(limiter.size).toBeGreaterThanOrEqual(2000);

    now += 16 * 60_000; // past the 15-minute window; none of those keys is ever seen again
    limiter.recordFailure("fresh@example.edu", "10.9.9.9");
    expect(limiter.size).toBe(2);
  });

  it("still blocks after 5 failures for one account inside the window", () => {
    const limiter = new LoginLimiter(() => new Date("2026-01-01T00:00:00Z"));
    for (let i = 0; i < 5; i++) limiter.recordFailure("a@example.edu", "1.1.1.1");
    expect(limiter.isBlocked("a@example.edu", "2.2.2.2")).toBe(true);
  });
});

describe("LoginLimiter size cap", () => {
  it("stays bounded when every attempt carries a new IP and account within one window", () => {
    const limiter = new LoginLimiter(() => new Date("2026-01-01T00:00:00Z"));
    for (let i = 0; i < 25_000; i++) limiter.recordFailure(`spoof${i}@example.edu`, `ip-${i}`);
    expect(limiter.size).toBeLessThanOrEqual(20_000);
  });
});
