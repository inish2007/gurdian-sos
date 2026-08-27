export type AlertLifecycleState =
  | "ALERT_CREATED"
  | "LOCAL"
  | "DELIVERY_PENDING"
  | "RELAYING"
  | "RELAYING/UPLOADING"
  | "GATEWAY_RECEIVED"
  | "BACKEND_RECEIVED"
  | "CAREGIVER_NOTIFIED"
  | "WAITING_FOR_CONNECTIVITY"
  | "ACKNOWLEDGED"
  | "RESOLVED";

export interface AlertLocation {
  lat: number;
  lng: number;
  accuracy_m?: number | undefined;
  label?: string | undefined;
}

export interface AlertTimelineEntry {
  status: AlertLifecycleState;
  timestamp: string;
  note?: string | undefined;
}

export interface DeliveryPathNode {
  node: string;
  status: "success" | "pending" | "failed" | "skipped";
  timestamp?: string | undefined;
  detail?: string | undefined;
}

export interface SimulatedAction {
  type: "CALL_PATIENT" | "CONTACT_CAREGIVER";
  timestamp: string;
  status: string;
  note?: string | undefined;
}

export interface AlertAcknowledgment {
  responder_id: string;
  timestamp: string;
}

export interface AlertResolution {
  responder_id: string;
  resolution_note: string;
  timestamp: string;
}

export interface Alert {
  alert_id: string;
  id: string; // alias
  event_id: string;
  user_id: string;
  patient_name?: string | undefined;
  event_type: string;
  urgency: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  risk_score: number;
  status: AlertLifecycleState;
  delivery_mode?: "INTERNET" | "BLE_MESH" | undefined;
  delivery_status_summary?: string | undefined;
  vitals?:
    | {
        heart_rate?: number | undefined;
        spo2?: number | undefined;
        activity?: string | undefined;
        location_label?: string | undefined;
      }
    | undefined;
  location?: AlertLocation | undefined;
  voice_response?: string | undefined;
  response_state?: "NO_RESPONSE" | "OK" | "HELP" | "PENDING" | undefined;
  assigned_responders?: string[] | undefined;
  acknowledgments?: AlertAcknowledgment[] | undefined;
  resolution?: AlertResolution | undefined;
  simulated_actions?: SimulatedAction[] | undefined;
  delivery_path?: DeliveryPathNode[] | undefined;
  timeline: AlertTimelineEntry[];
  created_at: string;
  updated_at: string;
}

type StoreSubscriber = (alerts: Alert[]) => void;
type AlertSubscriber = (alert: Alert) => void;

class AlertStore {
  private alerts: Map<string, Alert> = new Map();
  private storeSubscribers: Set<StoreSubscriber> = new Set();
  private alertSubscribers: Map<string, Set<AlertSubscriber>> = new Map();

  getAllAlerts(): Alert[] {
    return Array.from(this.alerts.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }

  getAlert(id: string): Alert | undefined {
    return this.alerts.get(id);
  }

  createAlert(
    payload: Partial<Alert> & { event_id?: string | undefined; user_id?: string | undefined },
  ): Alert {
    const timestamp = new Date().toISOString();
    const id =
      payload.alert_id ??
      payload.id ??
      `alt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const eventId =
      payload.event_id ?? `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const userId = payload.user_id ?? "usr_grandma_01";

    const initialStatus: AlertLifecycleState = payload.status ?? "ALERT_CREATED";

    const alert: Alert = {
      alert_id: id,
      id,
      event_id: eventId,
      user_id: userId,
      patient_name: payload.patient_name ?? "Grandma (Anita Rao)",
      event_type: payload.event_type ?? "FALL_DETECTED",
      urgency: payload.urgency ?? "HIGH",
      risk_score: payload.risk_score !== undefined ? payload.risk_score : 95,
      status: initialStatus,
      delivery_mode: payload.delivery_mode,
      delivery_status_summary: payload.delivery_status_summary,
      vitals: payload.vitals ?? {
        heart_rate: 124,
        spo2: 89,
        activity: "FALL",
        location_label: "Home",
      },
      location: payload.location ?? {
        lat: 12.9716,
        lng: 77.5946,
        accuracy_m: 15,
        label: "Home — Living Room",
      },
      voice_response: payload.voice_response ?? "NO_RESPONSE",
      response_state: payload.response_state ?? "NO_RESPONSE",
      assigned_responders: payload.assigned_responders ?? ["cg_ravi_01", "asha_kavitha_05"],
      acknowledgments: payload.acknowledgments ?? [],
      resolution: payload.resolution,
      simulated_actions: payload.simulated_actions ?? [],
      delivery_path: payload.delivery_path ?? [
        { node: "Patient Device", status: "success", timestamp },
        { node: "Relay 1", status: "pending" },
        { node: "Gateway", status: "pending" },
        { node: "Backend", status: "pending" },
        { node: "Caregiver Notification", status: "pending" },
      ],
      timeline: payload.timeline ?? [
        {
          status: initialStatus,
          timestamp,
          note: "Emergency alert triggered and registered locally.",
        },
      ],
      created_at: payload.created_at ?? timestamp,
      updated_at: timestamp,
    };

    this.alerts.set(id, alert);
    this.notifySubscribers(alert);
    return alert;
  }

  updateAlert(id: string, updates: Partial<Alert>): Alert | undefined {
    const existing = this.alerts.get(id);
    if (!existing) return undefined;

    const updated: Alert = {
      ...existing,
      ...updates,
      alert_id: existing.alert_id,
      id: existing.id,
      updated_at: new Date().toISOString(),
    };

    this.alerts.set(id, updated);
    this.notifySubscribers(updated);
    return updated;
  }

  deleteAlert(id: string): boolean {
    const deleted = this.alerts.delete(id);
    if (deleted) {
      this.alertSubscribers.delete(id);
      this.notifyStoreSubscribers();
    }
    return deleted;
  }

  clearStore(): void {
    this.alerts.clear();
    this.alertSubscribers.clear();
    this.notifyStoreSubscribers();
  }

  subscribe(subscriber: StoreSubscriber): () => void {
    this.storeSubscribers.add(subscriber);
    subscriber(this.getAllAlerts());
    return () => this.storeSubscribers.delete(subscriber);
  }

  subscribeToAlert(id: string, subscriber: AlertSubscriber): () => void {
    if (!this.alertSubscribers.has(id)) {
      this.alertSubscribers.set(id, new Set());
    }
    this.alertSubscribers.get(id)!.add(subscriber);
    const existing = this.getAlert(id);
    if (existing) {
      subscriber(existing);
    }
    return () => {
      const subs = this.alertSubscribers.get(id);
      if (subs) {
        subs.delete(subscriber);
        if (subs.size === 0) {
          this.alertSubscribers.delete(id);
        }
      }
    };
  }

  private notifySubscribers(alert: Alert): void {
    const subs = this.alertSubscribers.get(alert.id);
    if (subs) {
      subs.forEach((fn) => {
        try {
          fn(alert);
        } catch (e) {
          console.error("Error in alert subscriber:", e);
        }
      });
    }
    this.notifyStoreSubscribers();
  }

  private notifyStoreSubscribers(): void {
    const all = this.getAllAlerts();
    this.storeSubscribers.forEach((fn) => {
      try {
        fn(all);
      } catch (e) {
        console.error("Error in store subscriber:", e);
      }
    });
  }
}

// Global singleton instance
const globalForStore = globalThis as unknown as { __alertStoreInstance?: AlertStore | undefined };

export const store = globalForStore.__alertStoreInstance ?? new AlertStore();
if (process.env["NODE_ENV"] !== "production") {
  globalForStore.__alertStoreInstance = store;
}

export default store;
