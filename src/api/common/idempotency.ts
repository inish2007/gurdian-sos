import { db } from "@/db";
import type { IdempotencyKeyRecord } from "@/db";
import type { HttpStatus } from "./response";

export type IdempotencySource = "HEADER" | "BODY" | "NONE";

export interface ResolvedIdempotencySignal {
  key: string | null;
  source: IdempotencySource;
}

/**
 * Extracts and resolves the effective idempotency key.
 *
 * Precedence Rule:
 * 1. HTTP `Idempotency-Key` header (Primary).
 * 2. Body `client_event_id` (Secondary/Fallback).
 *
 * Rationale:
 * Standard HTTP headers (`Idempotency-Key`) represent the transport-level intent of the
 * calling client/gateway across network retries, whereas body IDs represent payload identifiers.
 * When both are present and differ, the HTTP header is authoritative for request deduplication.
 */
export function resolveIdempotencyKey(
  request: Request,
  bodyClientEventId?: string | null
): ResolvedIdempotencySignal {
  const headerKey =
    request.headers.get("Idempotency-Key") ??
    request.headers.get("idempotency-key") ??
    request.headers.get("X-Idempotency-Key");

  if (headerKey && headerKey.trim().length > 0) {
    return {
      key: headerKey.trim(),
      source: "HEADER",
    };
  }

  if (bodyClientEventId && bodyClientEventId.trim().length > 0) {
    return {
      key: bodyClientEventId.trim(),
      source: "BODY",
    };
  }

  return {
    key: null,
    source: "NONE",
  };
}

/**
 * Checks if an idempotency record or previously stored entity already exists for the given key.
 */
export function getCachedIdempotentResult(key: string): {
  targetId: string;
  targetType: IdempotencyKeyRecord["target_type"];
  responseBody: Record<string, unknown>;
  responseStatus: HttpStatus;
} | null {
  // 1. Check direct idempotency key table
  const record = db.getIdempotency(key);
  if (record && record.response_body) {
    return {
      targetId: record.target_id,
      targetType: record.target_type,
      responseBody: record.response_body,
      responseStatus: (record.response_status as HttpStatus) || 200,
    };
  }

  // 2. Check if key matches an existing event's client_event_id
  const existingEvent = db.getEventByClientEventId(key);
  if (existingEvent) {
    // Check if an alert was also created for this event
    const existingAlert = db.getAlertByEventId(existingEvent.id);
    const responseBody: Record<string, unknown> = {
      event_id: existingEvent.id,
      ...(existingAlert ? { alert_id: existingAlert.id, alert_status: existingAlert.status } : {}),
    };

    return {
      targetId: existingEvent.id,
      targetType: "EVENT",
      responseBody,
      responseStatus: 200,
    };
  }

  return null;
}

/**
 * Saves a completed operation's response body and target entity under the idempotency key.
 */
export function recordIdempotentResult(
  key: string,
  targetType: IdempotencyKeyRecord["target_type"],
  targetId: string,
  responseBody: Record<string, unknown>,
  status: HttpStatus = 200
): IdempotencyKeyRecord {
  return db.saveIdempotency({
    key,
    target_type: targetType,
    target_id: targetId,
    response_body: responseBody,
    response_status: status,
  });
}
