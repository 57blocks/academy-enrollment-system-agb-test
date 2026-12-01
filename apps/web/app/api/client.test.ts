import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, NetworkError, get } from "./client";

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
