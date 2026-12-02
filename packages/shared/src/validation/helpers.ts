import { z } from "zod";
import { AppError, COPY, type FieldError } from "../errors";

/** A NUL character cannot be stored by PostgreSQL text columns: refuse it at the schema layer (4xx, never 500). */
export const noNul = (s: string) => !s.includes("\u0000");

export const text = (message: string, max: number) =>
  z
    .string({ required_error: message, invalid_type_error: message })
    .trim()
    .min(1, message)
    .max(max, `Use at most ${max} characters.`)
    .refine(noNul, COPY.unsupportedCharacters);

export const uuid = (message = "Select a valid value.") => z.string({ required_error: message, invalid_type_error: message }).uuid(message);

/** Parse with zod; on failure throw the DEC-006 400 with one fieldErrors entry per issue. */
export function parseBody<S extends z.ZodTypeAny>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const seen = new Set<string>();
  const fieldErrors: FieldError[] = [];
  for (const issue of result.error.issues) {
    const field = issue.path.length ? String(issue.path[0]) : "body";
    // A body that is not an object at all ("Expected object, received array") is zod's wording, not ours.
    const message = issue.path.length ? issue.message : COPY.requestUnreadable;
    const key = `${field}:${message}`;
    if (!seen.has(key)) {
      seen.add(key);
      fieldErrors.push({ field, message });
    }
  }
  throw new AppError(400, "VALIDATION_ERROR", fieldErrors[0]?.message ?? "Invalid request.", fieldErrors);
}
