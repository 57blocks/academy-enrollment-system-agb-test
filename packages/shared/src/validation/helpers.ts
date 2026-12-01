import { z } from "zod";
import { AppError, type FieldError } from "../errors";

export const text = (message: string, max: number) =>
  z.string({ required_error: message, invalid_type_error: message }).trim().min(1, message).max(max, `Use at most ${max} characters.`);

export const uuid = (message = "Select a valid value.") => z.string({ required_error: message, invalid_type_error: message }).uuid(message);

/** Parse with zod; on failure throw the DEC-006 400 with one fieldErrors entry per issue. */
export function parseBody<S extends z.ZodTypeAny>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const seen = new Set<string>();
  const fieldErrors: FieldError[] = [];
  for (const issue of result.error.issues) {
    const field = issue.path.length ? String(issue.path[0]) : "body";
    const key = `${field}:${issue.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      fieldErrors.push({ field, message: issue.message });
    }
  }
  throw new AppError(400, "VALIDATION_ERROR", fieldErrors[0]?.message ?? "Invalid request.", fieldErrors);
}
