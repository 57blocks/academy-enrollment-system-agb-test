export interface FieldError { field: string; message: string }

/** An error response of the API (DEC-006): status + { code, message, fieldErrors? }. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fieldErrors: FieldError[] = []) {
    super(message);
    this.name = "ApiError";
  }
}
/** The request never got an answer (offline, connection refused, aborted by the network). */
export class NetworkError extends Error {
  constructor() {
    super("Connection problem. Check your network and try again.");
    this.name = "NetworkError";
  }
}

export async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      signal,
      credentials: "same-origin",
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new NetworkError();
  }
  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  // A 5xx that is not one of the API's own { code, message } answers comes from a proxy or gateway in front of a
  // dead API (Vite dev proxy 500, nginx 502/503/504, usually an empty or HTML body): same as "no answer" (AC-070).
  if (!res.ok && res.status >= 500 && typeof data?.code !== "string") throw new NetworkError();
  if (!res.ok) throw new ApiError(res.status, data?.code ?? "ERROR", data?.message ?? "Something went wrong. Try again.", data?.fieldErrors ?? []);
  return data as T;
}

export const get = <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal);
export const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? undefined);
export const patch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);
export const put = <T>(path: string, body: unknown) => request<T>("PUT", path, body);

export interface Page<T> { items: T[]; page: number; pageSize: number; total: number }
export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : "Something went wrong. Try again.");
