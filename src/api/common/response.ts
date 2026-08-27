import { ZodError } from "zod";
import type { ApiErrorResponse, ApiSuccessResponse } from "./types";

export type HttpStatus = 200 | 201 | 204 | 400 | 401 | 403 | 404 | 409 | 422 | 500;

export const StatusCodeMap: Record<string, HttpStatus> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 400,
  INVALID_PAYLOAD: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  DUPLICATE_RESOURCE: 409,
  STATE_CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  INTERNAL_ERROR: 500,
  SERVER_ERROR: 500,
};

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: HttpStatus;
  public readonly details?: unknown;

  constructor(
    code: string,
    message: string,
    status?: HttpStatus,
    details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status ?? StatusCodeMap[code] ?? 500;
    this.details = details;
  }
}

/**
 * Standard JSON Success Response Helper
 * Returns: { ok: true, data: T } with status 200 (or specified status)
 */
export function jsonSuccess<T>(
  data: T,
  status: HttpStatus = 200,
  headers?: HeadersInit
): Response {
  const body: ApiSuccessResponse<T> = {
    ok: true,
    data,
  };

  const responseHeaders = new Headers(headers);
  if (!responseHeaders.has("Content-Type")) {
    responseHeaders.set("Content-Type", "application/json");
  }

  return new Response(JSON.stringify(body), {
    status,
    headers: responseHeaders,
  });
}

/**
 * Standard JSON Error Response Helper
 * Returns: { ok: false, error: { code, message, details? } } with appropriate status code
 */
export function jsonError(
  code: string,
  message: string,
  details?: unknown,
  status?: HttpStatus,
  headers?: HeadersInit
): Response {
  const httpStatus = status ?? StatusCodeMap[code] ?? 500;
  const body: ApiErrorResponse = {
    ok: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };

  const responseHeaders = new Headers(headers);
  if (!responseHeaders.has("Content-Type")) {
    responseHeaders.set("Content-Type", "application/json");
  }

  return new Response(JSON.stringify(body), {
    status: httpStatus,
    headers: responseHeaders,
  });
}

// Convenience factories for standard error responses
export function badRequest(message = "Bad request", details?: unknown): Response {
  return jsonError("BAD_REQUEST", message, details, 400);
}

export function validationError(message = "Validation failed", details?: unknown): Response {
  return jsonError("VALIDATION_ERROR", message, details, 400);
}

export function unauthorized(message = "Unauthorized", details?: unknown): Response {
  return jsonError("UNAUTHORIZED", message, details, 401);
}

export function forbidden(message = "Forbidden", details?: unknown): Response {
  return jsonError("FORBIDDEN", message, details, 403);
}

export function notFound(message = "Resource not found", details?: unknown): Response {
  return jsonError("NOT_FOUND", message, details, 404);
}

export function conflict(message = "Conflict", details?: unknown): Response {
  return jsonError("CONFLICT", message, details, 409);
}

export function internalError(message = "Internal server error", details?: unknown): Response {
  return jsonError("INTERNAL_ERROR", message, details, 500);
}

/**
 * Formats a Zod validation error into human-readable field details
 */
export function formatZodError(error: ZodError): { field: string; message: string }[] {
  return error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));
}

/**
 * Top-level catch-all error handler for route execution
 */
export function handleError(error: unknown): Response {
  if (error instanceof ApiError) {
    return jsonError(error.code, error.message, error.details, error.status);
  }

  if (error instanceof ZodError) {
    return validationError("Validation failed", formatZodError(error));
  }

  if (error instanceof SyntaxError && "message" in error) {
    return badRequest("Malformed JSON in request body", { raw: error.message });
  }

  console.error("[API Error]", error);
  const message = error instanceof Error ? error.message : "An unexpected server error occurred";
  return internalError(message);
}
