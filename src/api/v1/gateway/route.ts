import { jsonSuccess, jsonError, formatZodError } from "@/api/common/response";
import type { RouteHandler } from "@/api/common/types";
import {
  resolveIdempotencyKey,
  getCachedIdempotentResult,
  recordIdempotentResult,
} from "@/api/common/idempotency";
import { GatewayPacketSchema, normalizeAndValidateGatewayPacket } from "./schema";
import { db } from "@/db";
import { mapPatientEventInputToRecord, type PatientEventInput } from "@/lib/integration/trackA";

/**
 * POST /api/v1/gateway/events (and /api/v1/gateway/packets)
 * Ingests forwarded offline BLE Mesh gateway emergency packets into the unified emergency lifecycle.
 */
export const handlePostGatewayEvents: RouteHandler = async (request) => {
  let body: unknown;
  try {
    const text = await request.text();
    if (!text || text.trim().length === 0) {
      return jsonError("INVALID_GATEWAY_PACKET", "Request body cannot be empty", [], 400);
    }
    body = JSON.parse(text);
  } catch (error) {
    return jsonError(
      "INVALID_GATEWAY_PACKET",
      "Malformed JSON payload in request body",
      [{ field: "body", message: error instanceof Error ? error.message : "Invalid JSON" }],
      400
    );
  }

  // 1. Validate incoming packet schema
  const validation = GatewayPacketSchema.safeParse(body);
  if (!validation.success) {
    return jsonError(
      "INVALID_GATEWAY_PACKET",
      "Invalid gateway packet format",
      formatZodError(validation.error),
      400
    );
  }

  // 2. Normalize packet, evaluate expiry & resolve pseudonym
  const packet = normalizeAndValidateGatewayPacket(validation.data);
  const now = new Date().toISOString();

  // 3. Reject expired packets
  if (packet.isExpired) {
    // Record delivery attempt even on rejection
    db.createDeliveryAttempt({
      transport: "GATEWAY",
      packet_id: packet.packetId,
      relay_id: packet.relayId ?? null,
      gateway_id: packet.gatewayId ?? null,
      status: "EXPIRED",
      error_message: `Gateway packet expired at ${packet.expiresAt}. Current time: ${now}`,
      attempted_at: now,
    });

    return jsonError(
      "EXPIRED_PACKET",
      "Gateway packet has expired and will not be escalated",
      {
        packet_id: packet.packetId,
        timestamp: packet.timestamp,
        expires_at: packet.expiresAt,
        expired_at: packet.expiresAt,
      },
      400
    );
  }

  // 4. Deduplicate using shared idempotency mechanism
  const idempotencySignal = resolveIdempotencyKey(request, packet.packetId);
  const effectiveKey = idempotencySignal.key ?? packet.packetId;

  const cached = getCachedIdempotentResult(effectiveKey);
  if (cached) {
    // Record telemetry for replay delivery attempt
    db.createDeliveryAttempt({
      alert_id: (cached.responseBody["alert_id"] as string) ?? null,
      event_id: (cached.responseBody["event_id"] as string) ?? null,
      transport: "GATEWAY",
      packet_id: packet.packetId,
      relay_id: packet.relayId ?? null,
      gateway_id: packet.gatewayId ?? null,
      status: "DELIVERED",
      error_message: "Duplicate gateway packet replay deduplicated (idempotent)",
      attempted_at: now,
    });

    return jsonSuccess(cached.responseBody, cached.responseStatus);
  }

  // 5. Map to normal event pipeline (shared with internet ingestion)
  const eventInput: PatientEventInput = {
    client_event_id: packet.clientEventId,
    user_id: packet.userId,
    type: packet.eventType,
    confidence: packet.confidence,
    timestamp: packet.timestamp,
    source: "GATEWAY",
    ...(packet.heartRate !== undefined ? { heart_rate: packet.heartRate } : {}),
    ...(packet.spo2 !== undefined ? { spo2: packet.spo2 } : {}),
    ...(packet.location ? { location: packet.location } : {}),
    voice_response: packet.responseState,
  };

  const eventRecord = mapPatientEventInputToRecord(eventInput, packet.userId);
  const savedEvent = db.createEvent(eventRecord);

  // 6. Map to alert lifecycle (if emergency outcome: HELP or NO_RESPONSE)
  let alert: ReturnType<typeof db.createAlert> | undefined = undefined;

  if (packet.responseState === "HELP" || packet.responseState === "NO_RESPONSE" || packet.urgency === "HIGH" || packet.urgency === "CRITICAL") {
    // Check if alert already exists for this event
    const existingAlert = db.getAlertByEventId(savedEvent.id);
    if (existingAlert) {
      alert = existingAlert;
    } else {
      alert = db.createAlert({
        event_id: savedEvent.id,
        user_id: savedEvent.user_id,
        status: "ESCALATING",
        urgency: packet.urgency,
        escalation_level: 1,
        assigned_responders: ["usr_caregiver_01", "usr_caregiver_02"],
        escalated_at: now,
      });

      // Record alert creation timeline entry
      db.createTimelineEntry({
        alert_id: alert.id,
        event_id: savedEvent.id,
        user_id: savedEvent.user_id,
        stage: "ALERT_CREATED",
        title: "Gateway Emergency Alert Escalating",
        description: `Offline BLE mesh packet forwarded by gateway (${packet.gatewayId ?? "gateway_01"}). Escalating to caregivers.`,
        metadata: {
          packetId: packet.packetId,
          relayId: packet.relayId,
          gatewayId: packet.gatewayId,
          responseState: packet.responseState,
        },
        occurred_at: now,
      });
    }
  }

  // 7. Record successful delivery attempt
  const delivery = db.createDeliveryAttempt({
    alert_id: alert?.id ?? null,
    event_id: savedEvent.id,
    transport: "GATEWAY",
    packet_id: packet.packetId,
    relay_id: packet.relayId ?? null,
    gateway_id: packet.gatewayId ?? null,
    status: "DELIVERED",
    attempted_at: now,
  });

  // 8. Record audit timeline entry for gateway reception
  db.createTimelineEntry({
    alert_id: alert?.id ?? null,
    event_id: savedEvent.id,
    user_id: savedEvent.user_id,
    stage: "EVENT_DETECTED",
    title: "Gateway Ingested BLE Emergency Packet",
    description: `Emergency packet received via BLE Mesh relay (${packet.relayId ?? "direct"}) and gateway (${packet.gatewayId ?? "gw_01"}).`,
    metadata: {
      packetId: packet.packetId,
      relayId: packet.relayId,
      gatewayId: packet.gatewayId,
      deliveryId: delivery.id,
    },
    occurred_at: now,
  });

  const responseData: Record<string, unknown> = {
    event_id: savedEvent.id,
    ...(alert ? { alert_id: alert.id, alert_status: alert.status } : {}),
    packet_id: packet.packetId,
    source: "GATEWAY",
  };

  // 9. Cache under effective idempotency key
  recordIdempotentResult(
    effectiveKey,
    "EVENT",
    savedEvent.id,
    responseData,
    201
  );

  return jsonSuccess(responseData, 201);
};
