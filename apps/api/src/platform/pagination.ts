import { AppError } from "@enrollment/shared";

export const PAGE_SIZE = 50;

export interface Page {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

/** page (1-based, default 1) and pageSize (default and max 50) from a query object (DEC-007). */
export function parsePage(query: Record<string, unknown> | undefined): Page {
  const q = query ?? {};
  const fieldErrors: { field: string; message: string }[] = [];
  const read = (name: string, fallback: number): number => {
    const raw = q[name];
    if (raw === undefined || raw === "") return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) {
      fieldErrors.push({ field: name, message: `${name} must be a whole number of 1 or more.` });
      return fallback;
    }
    return n;
  };
  const page = read("page", 1);
  const pageSize = Math.min(read("pageSize", PAGE_SIZE), PAGE_SIZE);
  // The offset must stay a safe integer, otherwise the database layer rejects it and the client sees a 500.
  if (!fieldErrors.length && !Number.isSafeInteger((page - 1) * pageSize)) {
    fieldErrors.push({ field: "page", message: "page must be a whole number of 1 or more." });
  }
  if (fieldErrors.length) throw new AppError(400, "VALIDATION_ERROR", fieldErrors[0].message, fieldErrors);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function pageOf<T>(items: T[], total: number, p: Page) {
  return { items, page: p.page, pageSize: p.pageSize, total };
}
