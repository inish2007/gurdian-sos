import { z, type ZodType } from "zod";
import { formatZodError, validationError, badRequest } from "./response";

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; response: Response };

/**
 * Parses and validates JSON body from a Request object.
 * Returns either validated data or a pre-formatted Response on error.
 */
export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<ValidationResult<T>> {
  let body: unknown;
  try {
    const text = await request.text();
    if (!text || text.trim().length === 0) {
      return {
        success: false,
        response: badRequest("Request body cannot be empty"),
      };
    }
    body = JSON.parse(text);
  } catch (error) {
    return {
      success: false,
      response: badRequest("Malformed JSON payload in request body", {
        error: error instanceof Error ? error.message : "Invalid JSON",
      }),
    };
  }

  const result = schema.safeParse(body);
  if (!result.success) {
    return {
      success: false,
      response: validationError("Request validation failed", formatZodError(result.error)),
    };
  }

  return { success: true, data: result.data };
}

/**
 * Parses and validates URL query search parameters against a Zod schema.
 */
export function parseSearchParams<T>(
  urlOrParams: URL | URLSearchParams,
  schema: ZodType<T>
): ValidationResult<T> {
  const searchParams =
    urlOrParams instanceof URL ? urlOrParams.searchParams : urlOrParams;

  const rawObj: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    rawObj[key] = value;
  }

  const result = schema.safeParse(rawObj);
  if (!result.success) {
    return {
      success: false,
      response: validationError("Query parameter validation failed", formatZodError(result.error)),
    };
  }

  return { success: true, data: result.data };
}

/**
 * Direct synchronous validator that throws formatted errors.
 */
export function validate<T>(schema: ZodType<T>, data: unknown): T {
  return schema.parse(data);
}
