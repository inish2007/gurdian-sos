import { jsonSuccess, jsonError, formatZodError } from "@/api/common/response";
import type { RouteHandler } from "@/api/common/types";
import {
  resolveIdempotencyKey,
  getCachedIdempotentResult,
  recordIdempotentResult,
} from "@/api/common/idempotency";
import { PostEventPayloadSchema, normalizeEventPayload } from "./schema";
import { db } from "@/db";
import {
  mapPatientEventInputToRecord,
  mapRiskAssessmentToRecord,
} from "@/lib/integration/trackA";

/**
 * POST /api/v1/events
 * Ingests and persists patient telemetry/emergency events with full idempotency support.
 */
export const handlePostEvent: RouteHandler = async (request) => {
  let body: unknown;
  try {
    const text = await request.text();
    if (!text || text.trim().length === 0) {
      return jsonError("INVALID_EVENT", "Request body cannot be empty", [], 400);
    }
    body = JSON.parse(text);
  } catch (error) {
    return jsonError(
      "INVALID_EVENT",
      "Malformed JSON payload in request body",
      [{ field: "body", message: error instanceof Error ? error.message : "Invalid JSON" }],
      400
    );
  }

  // Validate incoming payload
  const validation = PostEventPayloadSchema.safeParse(body);
  if (!validation.success) {
    return jsonError(
      "INVALID_EVENT",
      "Invalid event payload",
      formatZodError(validation.error),
      400
    );
  }

  // Normalize to internal contract
  const { eventInput, riskAssessment } = normalizeEventPayload(validation.data);

  // Resolve idempotency signal (Header 'Idempotency-Key' has priority over body 'client_event_id')
  const idempotencySignal = resolveIdempotencyKey(request, eventInput.client_event_id);

  if (idempotencySignal.key) {
    const cached = getCachedIdempotentResult(idempotencySignal.key);
    if (cached) {
      // Return previously computed result idempotently
      return jsonSuccess(cached.responseBody, cached.responseStatus);
    }
  }

  // Map to storage record and persist event
  const eventRecord = mapPatientEventInputToRecord(eventInput);
  const savedEvent = db.createEvent(eventRecord);

  // If a risk payload is included from Track A / client, persist as-is
  if (riskAssessment) {
    const riskRecord = mapRiskAssessmentToRecord(
      riskAssessment,
      savedEvent.id,
      savedEvent.user_id
    );
    db.createRiskAssessment(riskRecord);
  }

  // Record audit timeline entry for ingestion
  db.createTimelineEntry({
    event_id: savedEvent.id,
    user_id: savedEvent.user_id,
    stage: "EVENT_DETECTED",
    title: `Event Ingested: ${savedEvent.event_type}`,
    description: `Event received from source ${savedEvent.source}.`,
    metadata: {
      eventType: savedEvent.event_type,
      confidence: savedEvent.confidence,
      hasRiskPayload: Boolean(riskAssessment),
      clientEventId: savedEvent.client_event_id,
      idempotencySource: idempotencySignal.source,
    },
    occurred_at: savedEvent.event_timestamp,
  });

  const responseData: Record<string, unknown> = {
    event_id: savedEvent.id,
  };

  // Cache response under the active idempotency key
  if (idempotencySignal.key) {
    recordIdempotentResult(
      idempotencySignal.key,
      "EVENT",
      savedEvent.id,
      responseData,
      201
    );

    // If body client_event_id exists and was not the primary header key, link it as well
    if (
      eventInput.client_event_id &&
      eventInput.client_event_id !== idempotencySignal.key
    ) {
      recordIdempotentResult(
        eventInput.client_event_id,
        "EVENT",
        savedEvent.id,
        responseData,
        201
      );
    }
  }

  return jsonSuccess(responseData, 201);
};
