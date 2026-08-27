import { EventEmitter } from "node:events";
import type { CaregiverAlertDetailModel, CaregiverAlertSummary } from "../v1/alerts/read-model";
import { buildCaregiverAlertDetail } from "../v1/alerts/read-model";
import { db } from "@/db";

export type RealtimeEventType =
  | "INITIAL_STATE"
  | "ALERT_CREATED"
  | "ALERT_ESCALATED"
  | "ALERT_STATE_CHANGED"
  | "ALERT_ACKNOWLEDGED"
  | "ALERT_RESOLVED"
  | "ACTION_PERFORMED"
  | "TIMELINE_UPDATED"
  | "PING";

export interface RealtimeMessage {
  type: RealtimeEventType;
  alert_id?: string;
  status?: string;
  data?: unknown;
  timestamp: string;
}

class RealtimeBroker extends EventEmitter {
  private recentHistory: RealtimeMessage[] = [];
  private readonly MAX_HISTORY = 100;

  constructor() {
    super();
    this.setMaxListeners(200);
  }

  /**
   * Broadcasts a real-time message to all active SSE subscribers.
   */
  public broadcast(type: RealtimeEventType, alertId?: string, payload?: unknown): RealtimeMessage {
    const message: RealtimeMessage = {
      type,
      ...(alertId ? { alert_id: alertId } : {}),
      ...(payload !== undefined ? { data: payload } : {}),
      timestamp: new Date().toISOString(),
    };

    // Keep bounded history for polling queries
    this.recentHistory.push(message);
    if (this.recentHistory.length > this.MAX_HISTORY) {
      this.recentHistory.shift();
    }

    this.emit("message", message);
    if (alertId) {
      this.emit(`alert:${alertId}`, message);
    }

    return message;
  }

  /**
   * Retrieves messages since a specific timestamp for polling fallbacks.
   */
  public getMessagesSince(sinceIsoTimestamp: string): RealtimeMessage[] {
    const sinceTime = new Date(sinceIsoTimestamp).getTime();
    if (isNaN(sinceTime)) return this.recentHistory;

    return this.recentHistory.filter(
      (m) => new Date(m.timestamp).getTime() > sinceTime
    );
  }

  /**
   * Helper to broadcast full updated alert state
   */
  public notifyAlertStateChange(
    alertId: string,
    type: RealtimeEventType,
    extra?: Record<string, unknown>
  ): void {
    const alert = db.getAlert(alertId);
    let detail: CaregiverAlertDetailModel | undefined = undefined;
    if (alert) {
      detail = buildCaregiverAlertDetail(alert);
    }

    this.broadcast(type, alertId, {
      status: alert?.status,
      alert: detail,
      ...(extra ?? {}),
    });
  }
}

export const realtimeBroker = new RealtimeBroker();
