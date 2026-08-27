import { jsonSuccess, notFound, badRequest } from "@/api/common/response";
import type { RouteHandler } from "@/api/common/types";
import { transitionAlertState } from "@/api/common/state-machine";
import { buildCaregiverAlertDetail, buildCaregiverAlertSummary } from "./read-model";
import { realtimeBroker, type RealtimeMessage } from "@/api/common/realtime";
import { requireRole } from "@/api/common/auth";
import { db } from "@/db";

/**
 * GET /api/v1/alerts
 * Lists alerts for caregiver view. Defaults to active alerts (status != 'RESOLVED').
 * Supports ?status=active | all | CREATED | ESCALATING | PENDING_ACK | ACKNOWLEDGED | RESOLVED
 */
export const handleGetAlerts: RouteHandler = async (_request, context) => {
  const statusParam = context.searchParams.get("status")?.trim().toLowerCase();
  const userIdParam = context.searchParams.get("user_id")?.trim();

  let rawAlerts: ReturnType<typeof db.listActiveAlerts>;

  if (!statusParam || statusParam === "active") {
    rawAlerts = db.listActiveAlerts();
  } else if (statusParam === "all") {
    rawAlerts = Array.from(db.alerts.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  } else {
    const targetStatus = statusParam.toUpperCase();
    rawAlerts = Array.from(db.alerts.values())
      .filter((a) => a.status === targetStatus)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  if (userIdParam) {
    rawAlerts = rawAlerts.filter((a) => a.user_id === userIdParam);
  }

  const summaries = rawAlerts.map(buildCaregiverAlertSummary);

  return jsonSuccess({
    alerts: summaries,
    total: summaries.length,
  });
};

/**
 * GET /api/v1/alerts/:id
 * Returns the full Caregiver Read Model joined server-side into a single cohesive response.
 */
export const handleGetAlertDetail: RouteHandler = async (_request, context) => {
  const alertId = context.params["id"];
  if (!alertId) {
    return badRequest("Alert ID is required in URL path");
  }

  const alert = db.getAlert(alertId);
  if (!alert) {
    return notFound(`Alert with ID ${alertId} not found`);
  }

  const detailModel = buildCaregiverAlertDetail(alert);

  return jsonSuccess(detailModel);
};

/**
 * POST /api/v1/alerts/:id/acknowledge
 * Caregiver acknowledges the alert, stopping further escalation.
 * Protected by RBAC: Requires CAREGIVER or RESPONDER role.
 */
export const handlePostAlertAcknowledge: RouteHandler = async (request, context) => {
  const alertId = context.params["id"];
  if (!alertId) {
    return badRequest("Alert ID is required in URL path");
  }

  // 1. RBAC Guard: Only caregivers, responders, or admins may acknowledge
  const auth = requireRole(request, ["CAREGIVER", "RESPONDER"]);

  const currentAlert = db.getAlert(alertId);
  if (!currentAlert) {
    return notFound(`Alert with ID ${alertId} not found`);
  }

  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text && text.trim().length > 0) {
      body = JSON.parse(text);
    }
  } catch {
    // Optional body
  }

  const responderId = (body["responder_id"] ?? body["responderId"] ?? auth.userId) as string;
  const responderName = (body["responder_name"] ?? body["responderName"] ?? auth.name) as string;
  const note = (body["note"] ?? "Alert acknowledged by caregiver.") as string;

  const wasAlreadyAcknowledged = currentAlert.status === "ACKNOWLEDGED";

  // 2. Transition state via state machine (e.g. ESCALATING / PENDING_ACK -> ACKNOWLEDGED)
  // Throws 409 if alert is RESOLVED
  const updatedAlert = transitionAlertState(alertId, "ACKNOWLEDGED", {
    actorId: responderId,
    responderName,
    note,
  });

  // Only create acknowledgment record if not already acknowledged
  const existingAcks = db.getAcknowledgmentsByAlert(updatedAlert.id);
  let ack = existingAcks.length > 0 ? existingAcks[existingAcks.length - 1] : undefined;

  if (!wasAlreadyAcknowledged) {
    ack = db.createAcknowledgment({
      alert_id: updatedAlert.id,
      responder_id: responderId,
      responder_name: responderName,
      note,
      acknowledged_at: new Date().toISOString(),
    });
  }

  return jsonSuccess({
    alert_id: updatedAlert.id,
    status: updatedAlert.status,
    alert: buildCaregiverAlertDetail(updatedAlert),
    acknowledgment: ack ?? null,
    message: wasAlreadyAcknowledged
      ? "Alert is already acknowledged (idempotent)."
      : "Alert acknowledged successfully. Escalation stopped.",
  });
};

/**
 * POST /api/v1/alerts/:id/resolve
 * Resolves an active emergency alert.
 * Protected by RBAC: Requires CAREGIVER or RESPONDER role.
 */
export const handlePostAlertResolve: RouteHandler = async (request, context) => {
  const alertId = context.params["id"];
  if (!alertId) {
    return badRequest("Alert ID is required in URL path");
  }

  // 1. RBAC Guard: Only caregivers, responders, or admins may resolve
  const auth = requireRole(request, ["CAREGIVER", "RESPONDER"]);

  const currentAlert = db.getAlert(alertId);
  if (!currentAlert) {
    return notFound(`Alert with ID ${alertId} not found`);
  }

  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text && text.trim().length > 0) {
      body = JSON.parse(text);
    }
  } catch {
    // Optional body
  }

  const actorId = (body["actor_id"] ?? body["actorId"] ?? auth.userId) as string;
  const note = (body["note"] ?? "Alert resolved.") as string;

  const wasAlreadyResolved = currentAlert.status === "RESOLVED";

  // 2. Transition state to terminal RESOLVED
  const updatedAlert = transitionAlertState(alertId, "RESOLVED", {
    actorId,
    note,
  });

  return jsonSuccess({
    alert_id: updatedAlert.id,
    status: updatedAlert.status,
    alert: buildCaregiverAlertDetail(updatedAlert),
    message: wasAlreadyResolved
      ? "Alert is already resolved (idempotent)."
      : "Alert marked as resolved.",
  });
};

/**
 * POST /api/v1/alerts/:id/call
 * Records a caregiver call action (simulated for hackathon).
 * Protected by RBAC: Requires CAREGIVER or RESPONDER role.
 */
export const handlePostAlertCall: RouteHandler = async (request, context) => {
  const alertId = context.params["id"];
  if (!alertId) {
    return badRequest("Alert ID is required in URL path");
  }

  // RBAC Guard
  const auth = requireRole(request, ["CAREGIVER", "RESPONDER"]);

  const alert = db.getAlert(alertId);
  if (!alert) {
    return notFound(`Alert with ID ${alertId} not found`);
  }

  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text && text.trim().length > 0) {
      body = JSON.parse(text);
    }
  } catch {
    // Optional body
  }

  const actorId = (body["actor_id"] ?? body["actorId"] ?? auth.userId) as string;
  const now = new Date().toISOString();

  // 1. Record alert action
  const action = db.createAction({
    alert_id: alert.id,
    actor_id: actorId,
    action_type: "CALL_PATIENT",
    is_simulated: true,
    result: "SIMULATED_CALL_INITIATED",
    payload: {
      ...body,
      is_simulated: true,
      channel: "VOICE_CALL",
    },
    performed_at: now,
  });

  // 2. Record delivery attempt (with clear simulated status/note)
  const delivery = db.createDeliveryAttempt({
    alert_id: alert.id,
    event_id: alert.event_id,
    transport: "SMS",
    status: "FORWARDED",
    error_message: "Simulated voice call dispatch (hackathon demo mode).",
    attempted_at: now,
  });

  // 3. Append audit timeline entry
  db.createTimelineEntry({
    alert_id: alert.id,
    event_id: alert.event_id,
    user_id: alert.user_id,
    actor_id: actorId,
    stage: "ACTION_PERFORMED",
    title: "Caregiver Action: Call Patient (Simulated)",
    description: "Simulated outbound voice call to patient initiated by caregiver.",
    metadata: {
      actionId: action.id,
      deliveryId: delivery.id,
      isSimulated: true,
      channel: "VOICE",
    },
    occurred_at: now,
  });

  // Broadcast action performed
  realtimeBroker.broadcast("ACTION_PERFORMED", alert.id, {
    action,
    delivery,
  });

  return jsonSuccess({
    action,
    delivery_attempt: delivery,
    is_simulated: true,
    alert: buildCaregiverAlertDetail(alert),
    message: "Call action recorded (simulated for hackathon demo).",
  });
};

/**
 * POST /api/v1/alerts/:id/contact-caregiver
 * Records a caregiver outreach action (simulated for hackathon).
 * Protected by RBAC: Requires CAREGIVER or RESPONDER role.
 */
export const handlePostAlertContactCaregiver: RouteHandler = async (request, context) => {
  const alertId = context.params["id"];
  if (!alertId) {
    return badRequest("Alert ID is required in URL path");
  }

  // RBAC Guard
  const auth = requireRole(request, ["CAREGIVER", "RESPONDER"]);

  const alert = db.getAlert(alertId);
  if (!alert) {
    return notFound(`Alert with ID ${alertId} not found`);
  }

  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text && text.trim().length > 0) {
      body = JSON.parse(text);
    }
  } catch {
    // Optional body
  }

  const actorId = (body["actor_id"] ?? body["actorId"] ?? auth.userId) as string;
  const recipientId = (body["recipient_id"] ?? body["recipientId"] ?? "usr_caregiver_02") as string;
  const now = new Date().toISOString();

  // 1. Record alert action
  const action = db.createAction({
    alert_id: alert.id,
    actor_id: actorId,
    action_type: "CONTACT_CAREGIVER",
    is_simulated: true,
    result: "SIMULATED_CONTACT_SENT",
    payload: {
      ...body,
      recipient_id: recipientId,
      is_simulated: true,
      channel: "PUSH_NOTIFICATION",
    },
    performed_at: now,
  });

  // 2. Record delivery attempt (with clear simulated status/note)
  const delivery = db.createDeliveryAttempt({
    alert_id: alert.id,
    event_id: alert.event_id,
    transport: "FCM",
    status: "FORWARDED",
    error_message: "Simulated outreach notification dispatched to secondary caregiver (hackathon demo mode).",
    attempted_at: now,
  });

  // 3. Append audit timeline entry
  db.createTimelineEntry({
    alert_id: alert.id,
    event_id: alert.event_id,
    user_id: alert.user_id,
    actor_id: actorId,
    stage: "ACTION_PERFORMED",
    title: "Caregiver Action: Contact Caregiver (Simulated)",
    description: `Simulated outreach notification dispatched to caregiver (${recipientId}).`,
    metadata: {
      actionId: action.id,
      deliveryId: delivery.id,
      recipientId,
      isSimulated: true,
      channel: "FCM",
    },
    occurred_at: now,
  });

  // Broadcast action performed
  realtimeBroker.broadcast("ACTION_PERFORMED", alert.id, {
    action,
    delivery,
  });

  return jsonSuccess({
    action,
    delivery_attempt: delivery,
    is_simulated: true,
    alert: buildCaregiverAlertDetail(alert),
    message: "Caregiver outreach recorded (simulated for hackathon demo).",
  });
};

/**
 * GET /api/v1/alerts/stream
 * Server-Sent Events (SSE) stream for caregiver realtime dashboard updates.
 */
export const handleGetAlertsStream: RouteHandler = async (request) => {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // 1. Send immediate INITIAL_STATE snapshot upon connection
      const activeAlerts = db.listActiveAlerts().map(buildCaregiverAlertDetail);
      const initialPayload = JSON.stringify({
        activeAlerts,
        total: activeAlerts.length,
        timestamp: new Date().toISOString(),
      });

      controller.enqueue(
        encoder.encode(`event: INITIAL_STATE\ndata: ${initialPayload}\n\n`)
      );

      // 2. Register listener on realtime broker
      const messageListener = (msg: RealtimeMessage) => {
        try {
          const sseEvent = `event: ${msg.type}\ndata: ${JSON.stringify(msg)}\n\n`;
          controller.enqueue(encoder.encode(sseEvent));
        } catch {
          // Stream closed
        }
      };

      realtimeBroker.on("message", messageListener);

      // 3. Keep-alive heartbeat interval (every 15 seconds)
      const heartbeatInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keep-alive\n\n`));
        } catch {
          clearInterval(heartbeatInterval);
        }
      }, 15000);

      // 4. Cleanup on abort/close
      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeatInterval);
        realtimeBroker.off("message", messageListener);
        try {
          controller.close();
        } catch {
          // Ignore
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
};

/**
 * GET /api/v1/alerts/poll
 * Lightweight delta polling endpoint for low-bandwidth environments.
 * Supports ?since=<ISO_8601_TIMESTAMP>
 */
export const handleGetAlertsPoll: RouteHandler = async (_request, context) => {
  const sinceParam = context.searchParams.get("since");
  const messages = sinceParam
    ? realtimeBroker.getMessagesSince(sinceParam)
    : realtimeBroker.getMessagesSince(new Date(Date.now() - 60000).toISOString());

  const activeAlerts = db.listActiveAlerts().map(buildCaregiverAlertSummary);

  return jsonSuccess({
    messages,
    active_alerts: activeAlerts,
    server_time: new Date().toISOString(),
  });
};
