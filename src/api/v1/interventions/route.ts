import { jsonSuccess, jsonError, formatZodError, badRequest, notFound } from "@/api/common/response";
import type { RouteHandler } from "@/api/common/types";
import { InterventionResponseSchema, normalizeInterventionResponse } from "./schema";
import { transitionAlertState } from "@/api/common/state-machine";
import { db } from "@/db";
import { generatePrefixedId } from "@/db/id";

/**
 * POST /api/v1/interventions/:id/response
 * Ingests user intervention outcome (OK, HELP, NO_RESPONSE) and drives emergency escalation.
 */
export const handlePostInterventionResponse: RouteHandler = async (request, context) => {
  const interventionId = context.params["id"];
  if (!interventionId) {
    return badRequest("Intervention ID is required in URL path");
  }

  let body: unknown;
  try {
    const text = await request.text();
    if (!text || text.trim().length === 0) {
      return jsonError("VALIDATION_ERROR", "Request body cannot be empty", [], 400);
    }
    body = JSON.parse(text);
  } catch (error) {
    return jsonError(
      "VALIDATION_ERROR",
      "Malformed JSON payload in request body",
      [{ field: "body", message: error instanceof Error ? error.message : "Invalid JSON" }],
      400
    );
  }

  const validation = InterventionResponseSchema.safeParse(body);
  if (!validation.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Invalid intervention response payload",
      formatZodError(validation.error),
      400
    );
  }

  const { response, userId, eventId, note } = normalizeInterventionResponse(validation.data);
  const now = new Date().toISOString();

  // Find or instantiate intervention record
  let intervention = db.getIntervention(interventionId);
  if (!intervention) {
    const targetUserId = userId ?? "usr_grandma_demo";
    const targetEventId = eventId ?? generatePrefixedId("evt");

    // Ensure event exists
    if (!db.getEvent(targetEventId)) {
      db.createEvent({
        id: targetEventId,
        user_id: targetUserId,
        event_type: "FALL_DETECTED",
        confidence: 0.9,
        source: "INTERNET",
        event_timestamp: now,
      });
    }

    intervention = db.createIntervention({
      id: interventionId,
      event_id: targetEventId,
      user_id: targetUserId,
      status: "PENDING",
      prompt_message: "Are you okay?",
      timer_seconds: 20,
      expires_at: new Date(Date.now() + 20000).toISOString(),
    });
  }

  // Branch 1: OK Response -> Patient is safe, cancel escalation, do NOT create alert
  if (response === "OK") {
    const updatedIntervention = db.updateIntervention(intervention.id, {
      status: "OK",
      response_value: "OK",
      responded_at: now,
    })!;

    // If an alert was already created in CREATED state, resolve it
    const existingAlert = db.getAlertByEventId(updatedIntervention.event_id);
    if (existingAlert && existingAlert.status !== "RESOLVED") {
      transitionAlertState(existingAlert.id, "RESOLVED", {
        actorId: updatedIntervention.user_id,
        note: "Emergency alert cancelled/resolved because patient responded OK.",
      });
    }

    // Record timeline entry
    db.createTimelineEntry({
      event_id: updatedIntervention.event_id,
      user_id: updatedIntervention.user_id,
      stage: "INTERVENTION_RESPONDED",
      title: "Patient Responded: OK",
      description: note ?? "Patient confirmed they are okay. Emergency escalation cancelled.",
      metadata: {
        interventionId: updatedIntervention.id,
        outcome: "OK",
      },
      occurred_at: now,
    });

    return jsonSuccess({
      intervention_id: updatedIntervention.id,
      status: "OK",
      escalated: false,
      message: "Patient confirmed OK. No emergency alert created.",
    });
  }

  // Branch 2: HELP or NO_RESPONSE -> Create or activate emergency alert and start escalation
  const updatedIntervention = db.updateIntervention(intervention.id, {
    status: response,
    response_value: response,
    responded_at: now,
  })!;

  // Check if alert already exists for this event
  let alert = db.getAlertByEventId(updatedIntervention.event_id);

  if (alert) {
    // If alert exists in CREATED state, escalate it
    if (alert.status === "CREATED") {
      alert = transitionAlertState(alert.id, "ESCALATING", {
        actorId: updatedIntervention.user_id,
        note: response === "HELP" ? "Patient requested help." : "No response detected (timeout).",
      });
    }
  } else {
    // Create new emergency alert in ESCALATING state
    alert = db.createAlert({
      event_id: updatedIntervention.event_id,
      user_id: updatedIntervention.user_id,
      intervention_id: updatedIntervention.id,
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01", "usr_caregiver_02"],
      escalated_at: now,
    });

    // Record alert creation timeline entry
    db.createTimelineEntry({
      alert_id: alert.id,
      event_id: alert.event_id,
      user_id: alert.user_id,
      stage: "ALERT_CREATED",
      title: `Emergency Alert Created: ${response}`,
      description: `Alert created and escalating to caregivers due to outcome: ${response}.`,
      metadata: {
        interventionId: updatedIntervention.id,
        alertStatus: "ESCALATING",
        outcome: response,
      },
      occurred_at: now,
    });
  }

  // Record intervention response timeline entry
  db.createTimelineEntry({
    alert_id: alert.id,
    event_id: updatedIntervention.event_id,
    user_id: updatedIntervention.user_id,
    stage: "INTERVENTION_RESPONDED",
    title: response === "HELP" ? "Patient Requested Help" : "No Response Detected (Timeout)",
    description:
      note ??
      (response === "HELP"
        ? "Patient pressed HELP. Emergency alert escalating."
        : "Simulated 20-second timeout elapsed with no response. Emergency alert escalating."),
    metadata: {
      interventionId: updatedIntervention.id,
      alertId: alert.id,
      outcome: response,
    },
    occurred_at: now,
  });

  return jsonSuccess({
    intervention_id: updatedIntervention.id,
    alert_id: alert.id,
    status: updatedIntervention.status,
    alert_status: alert.status,
    escalated: true,
  });
};
