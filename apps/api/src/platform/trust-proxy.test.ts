import { describe, expect, it } from "vitest";
import { parseTrustProxy } from "./production-config";

describe("parseTrustProxy", () => {
  it("is off by default and for false", () => {
    expect(parseTrustProxy({})).toBe(false);
    expect(parseTrustProxy({ TRUST_PROXY: "false" })).toBe(false);
  });
  it("accepts a hop count or a proxy address list", () => {
    const one = parseTrustProxy({ TRUST_PROXY: "1" }) as (a: string, hop: number) => boolean;
    expect([one("x", 0), one("x", 1), one("x", 2)]).toEqual([true, false, false]);
    expect(parseTrustProxy({ TRUST_PROXY: "10.0.0.0/8, 192.168.1.5" })).toEqual(["10.0.0.0/8", "192.168.1.5"]);
  });
  it("refuses the blanket `true` that trusts a client-supplied X-Forwarded-For, and junk", () => {
    expect(() => parseTrustProxy({ TRUST_PROXY: "true" })).toThrow(/hop count/);
    expect(() => parseTrustProxy({ TRUST_PROXY: "yes please" })).toThrow();
  });
});
