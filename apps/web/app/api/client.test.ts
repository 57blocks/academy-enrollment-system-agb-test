import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, NetworkError, get, post } from "./client";

const respond = (status: number, body: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
afterEach(() => vi.unstubAllGlobals());

describe("request()", () => {
  it.each([
    [500, ""],
    [502, "<html>Bad Gateway</html>"],
    [503, ""],
    [504, "<html>Gateway Timeout</html>"],
  ])("treats a proxy's %i without an API error body as a network failure (AC-070)", async (status, body) => {
    respond(status, body);
    await expect(get("/api/x")).rejects.toBeInstanceOf(NetworkError);
  });

  it("keeps the API's own 5xx answers as ApiError", async () => {
    respond(503, JSON.stringify({ code: "SERVICE_UNAVAILABLE", message: "Try later." }));
    await expect(get("/api/x")).rejects.toMatchObject({ name: "ApiError", status: 503, code: "SERVICE_UNAVAILABLE" });
  });

  it("keeps 4xx answers as ApiError", async () => {
    respond(404, "");
    await expect(get("/api/x")).rejects.toBeInstanceOf(ApiError);
  });
});

describe("request() headers", () => {
  const capture = () => {
    const calls: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response("{}", { status: 200 });
    }));
    return calls;
  };

  it("sends no body and no JSON content-type on a GET", async () => {
    const calls = capture();
    await get("/api/x");
    expect(calls[0].body).toBeUndefined();
    expect(calls[0].headers).toBeUndefined();
  });

  it("sends a JSON body with content-type application/json on a POST", async () => {
    const calls = capture();
    await post("/api/x", { a: 1 });
    expect(calls[0].body).toBe(JSON.stringify({ a: 1 }));
    expect(calls[0].headers).toEqual({ "content-type": "application/json" });
  });
});
