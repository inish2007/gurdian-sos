import { db } from "@/db";
import type { AlertRecord, AlertStatus } from "@/db";
import { ApiError } from "./response";
import { realtimeBroker } from "./realtime";

/**
 * Alert State Machine Transition Map
 * Legal lifecycle: CREATED -> ESCALATING -> PENDING_ACK -> ACKNOWLEDGED -> RESOLVED
 */
export const ValidAlertTransitions: Record<AlertStatus, readonly AlertStatus[]> = {
  CREATED: ["ESCALATING", "PENDING_ACK", "RESOLVED"],
  ESCALATING: ["PENDING_ACK", "ACKNOWLEDGED", "RESOLVED"],
  PENDING_ACK: ["ACKNOWLEDGED", "RESOLVED"],
  ACKNOWLEDGED: ["RESOLVED"],
  RESOLVED: [], // Terminal state
} as const;

/**
 * Checks whether transitioning from `currentStatus` to `nextStatus` is allowed.
 */
export function isValidAlertTransition(
  currentStatus: AlertStatus,
  nextStatus: AlertStatus
): boolean {
  if (currentStatus === nextStatus) return true; // Idempotent no-op
  const allowed = ValidAlertTransitions[currentStatus];
  return allowed ? allowed.includes(nextStatus) : false;
}

export interface TransitionOptions {
  actorId?: string;
  responderName?: string;
  note?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Transitions an alert to a new state, enforcing the state machine.
 * Throws ApiError with HTTP 409 on invalid transition.
 */
export function transitionAlertState(
  alertId: string,
  nextStatus: AlertStatus,
  options: TransitionOptions = {}
): AlertRecord {
  const alert = db.getAlert(alertId);
  if (!alert) {
    throw new ApiError("ALERT_NOT_FOUND", `Alert with ID ${alertId} not found`, 404, { alertId });
  }

  const currentStatus = alert.status;

  if (!isValidAlertTransition(currentStatus, nextStatus)) {
    throw new ApiError(
      "INVALID_STATE_TRANSITION",
      `Invalid alert transition from ${currentStatus} to ${nextStatus}`,
      409,
      {
        alertId,
        currentStatus,
        attemptedStatus: nextStatus,
        allowedTransitions: ValidAlertTransitions[currentStatus],
      }
    );
  }

  // If same state, return existing alert idempotently
  if (currentStatus === nextStatus) {
    return alert;
  }

  const now = new Date().toISOString();
  const updates: Partial<AlertRecord> = {
    status: nextStatus,
  };

  if (nextStatus === "ESCALATING" && !alert.escalated_at) {
    updates.escalated_at = now;
  } else if (nextStatus === "ACKNOWLEDGED" && !alert.acknowledged_at) {
    updates.acknowledged_at = now;
  } else if (nextStatus === "RESOLVED" && !alert.resolved_at) {
    updates.resolved_at = now;
  }

  const updatedAlert = db.updateAlert(alertId, updates);
  if (!updatedAlert) {
    throw new ApiError("INTERNAL_ERROR", "Failed to update alert state", 500);
  }

  // Record audit timeline entry for this legal state transition
  db.createTimelineEntry({
    alert_id: updatedAlert.id,
    event_id: updatedAlert.event_id,
    user_id: updatedAlert.user_id,
    actor_id: options.actorId ?? null,
    stage: nextStatus === "RESOLVED" ? "RESOLVED" : nextStatus === "ACKNOWLEDGED" ? "ACKNOWLEDGED" : "ESCALATING",
    title: `Alert State Changed: ${nextStatus}`,
    description: options.note ?? `Alert transitioned from ${currentStatus} to ${nextStatus}.`,
    metadata: {
      from: currentStatus,
      to: nextStatus,
      ...(options.metadata ?? {}),
    },
    occurred_at: now,
  });

  // Broadcast realtime state transition
  realtimeBroker.notifyAlertStateChange(
    updatedAlert.id,
    nextStatus === "RESOLVED"
      ? "ALERT_RESOLVED"
      : nextStatus === "ACKNOWLEDGED"
        ? "ALERT_ACKNOWLEDGED"
        : "ALERT_STATE_CHANGED"
  );

  return updatedAlert;
}
