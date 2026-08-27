import { store, type Alert, type AlertLifecycleState, type DeliveryPathNode } from "./store";
import { getDevConfig } from "./devConfig";

export const LIFECYCLE_STEPS: AlertLifecycleState[] = [
  "ALERT_CREATED",
  "LOCAL",
  "DELIVERY_PENDING",
  "RELAYING",
  "RELAYING/UPLOADING",
  "GATEWAY_RECEIVED",
  "BACKEND_RECEIVED",
  "CAREGIVER_NOTIFIED",
  "WAITING_FOR_CONNECTIVITY",
  "ACKNOWLEDGED",
  "RESOLVED",
];

const activeTimers = new Map<string, NodeJS.Timeout[]>();

export function clearAlertTimers(alertId: string): void {
  const timers = activeTimers.get(alertId);
  if (timers) {
    timers.forEach((t) => clearTimeout(t));
    activeTimers.delete(alertId);
  }
}

export function clearAllAlertTimers(): void {
  activeTimers.forEach((timers) => {
    timers.forEach((t) => clearTimeout(t));
  });
  activeTimers.clear();
}

export function startAlertLifecycle(alertId: string): Alert | undefined {
  const alert = store.getAlert(alertId);
  if (!alert) return undefined;

  clearAlertTimers(alertId);
  const timers: NodeJS.Timeout[] = [];
  const devConfig = getDevConfig();

  if (devConfig.internetAvailable) {
    // ==========================================
    // PATH 1: Internet Available (B1 Happy Path)
    // ==========================================
    const initialTs = new Date().toISOString();
    store.updateAlert(alertId, {
      delivery_mode: "INTERNET",
      delivery_status_summary: "Direct internet uplink available. Transmitting to backend.",
      delivery_path: [
        { node: "Patient Device", status: "success", timestamp: initialTs },
        { node: "Relay 1", status: "skipped", detail: "Direct internet uplink" },
        { node: "Gateway", status: "pending" },
        { node: "Backend", status: "pending" },
        { node: "Caregiver Notification", status: "pending" },
      ],
    });

    const internetSteps: Array<{
      status: AlertLifecycleState;
      delayMs: number;
      note: string;
      updateDeliveryPath: (ts: string) => DeliveryPathNode[];
    }> = [
      {
        status: "DELIVERY_PENDING",
        delayMs: 600,
        note: "Transport manager preparing emergency packet for dispatch.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success", timestamp: ts },
          { node: "Relay 1", status: "skipped", detail: "Direct internet uplink" },
          { node: "Gateway", status: "pending" },
          { node: "Backend", status: "pending" },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "RELAYING/UPLOADING",
        delayMs: 1300,
        note: "Transmitting emergency packet over internet uplink.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "skipped", detail: "Direct internet uplink" },
          { node: "Gateway", status: "success", timestamp: ts },
          { node: "Backend", status: "pending" },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "BACKEND_RECEIVED",
        delayMs: 2000,
        note: "Backend received and verified emergency event payload.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "skipped", detail: "Direct internet uplink" },
          { node: "Gateway", status: "success" },
          { node: "Backend", status: "success", timestamp: ts },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "CAREGIVER_NOTIFIED",
        delayMs: 2800,
        note: "Escalation dispatch: Caregiver dashboard alert pushed.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "skipped", detail: "Direct internet uplink" },
          { node: "Gateway", status: "success" },
          { node: "Backend", status: "success" },
          { node: "Caregiver Notification", status: "success", timestamp: ts },
        ],
      },
    ];

    for (const step of internetSteps) {
      const timer = setTimeout(() => {
        const current = store.getAlert(alertId);
        if (!current) return;
        if (current.status === "ACKNOWLEDGED" || current.status === "RESOLVED") return;

        const ts = new Date().toISOString();
        const updatedTimeline = [
          ...current.timeline,
          { status: step.status, timestamp: ts, note: step.note },
        ];

        store.updateAlert(alertId, {
          status: step.status,
          timeline: updatedTimeline,
          delivery_path: step.updateDeliveryPath(ts),
          delivery_status_summary: step.note,
        });
      }, step.delayMs);

      timers.push(timer);
    }
  } else if (!devConfig.noRelayAvailable) {
    // ==========================================
    // PATH 2: Internet OFF, BLE Mesh Available
    // LOCAL → RELAYING (Relay 1 ✓, ~1s) → RELAYING (Relay 2 ✓, ~1s) → GATEWAY_RECEIVED (~1s) → BACKEND_RECEIVED → CAREGIVER_NOTIFIED
    // ==========================================
    const initialTs = new Date().toISOString();
    store.updateAlert(alertId, {
      status: "LOCAL",
      delivery_mode: "BLE_MESH",
      delivery_status_summary:
        "Internet offline. Emergency packet queued in local outbox, initiating BLE mesh discovery.",
      delivery_path: [
        { node: "Patient Device", status: "success", timestamp: initialTs },
        { node: "Relay 1", status: "pending" },
        { node: "Relay 2", status: "pending" },
        { node: "Gateway", status: "pending" },
        { node: "Backend", status: "pending" },
        { node: "Caregiver Notification", status: "pending" },
      ],
      timeline: [
        {
          status: "LOCAL",
          timestamp: initialTs,
          note: "Internet offline: Emergency packet stored in local outbox (TTL=7 hops).",
        },
      ],
    });

    const meshSteps: Array<{
      status: AlertLifecycleState;
      delayMs: number;
      note: string;
      updateDeliveryPath: (ts: string) => DeliveryPathNode[];
    }> = [
      {
        status: "RELAYING",
        delayMs: 1000,
        note: "Relay 1 ✓: Packet hopped to nearby BLE peer (Relay 1).",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success", timestamp: ts },
          { node: "Relay 2", status: "pending" },
          { node: "Gateway", status: "pending" },
          { node: "Backend", status: "pending" },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "RELAYING",
        delayMs: 2000,
        note: "Relay 2 ✓: Packet forwarded through multi-hop BLE mesh to Relay 2.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success" },
          { node: "Relay 2", status: "success", timestamp: ts },
          { node: "Gateway", status: "pending" },
          { node: "Backend", status: "pending" },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "GATEWAY_RECEIVED",
        delayMs: 3000,
        note: "Gateway ✓: Reached mesh gateway device with internet connection.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success" },
          { node: "Relay 2", status: "success" },
          { node: "Gateway", status: "success", timestamp: ts },
          { node: "Backend", status: "pending" },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "BACKEND_RECEIVED",
        delayMs: 3800,
        note: "Backend ✓: Gateway successfully posted emergency packet to backend API.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success" },
          { node: "Relay 2", status: "success" },
          { node: "Gateway", status: "success" },
          { node: "Backend", status: "success", timestamp: ts },
          { node: "Caregiver Notification", status: "pending" },
        ],
      },
      {
        status: "CAREGIVER_NOTIFIED",
        delayMs: 4600,
        note: "Caregiver Notified ✓: Alert dispatched to Caregiver dashboard.",
        updateDeliveryPath: (ts) => [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success" },
          { node: "Relay 2", status: "success" },
          { node: "Gateway", status: "success" },
          { node: "Backend", status: "success" },
          { node: "Caregiver Notification", status: "success", timestamp: ts },
        ],
      },
    ];

    for (const step of meshSteps) {
      const timer = setTimeout(() => {
        const current = store.getAlert(alertId);
        if (!current) return;
        if (current.status === "ACKNOWLEDGED" || current.status === "RESOLVED") return;

        const ts = new Date().toISOString();
        const updatedTimeline = [
          ...current.timeline,
          { status: step.status, timestamp: ts, note: step.note },
        ];

        store.updateAlert(alertId, {
          status: step.status,
          timeline: updatedTimeline,
          delivery_path: step.updateDeliveryPath(ts),
          delivery_status_summary: step.note,
        });
      }, step.delayMs);

      timers.push(timer);
    }
  } else {
    // ==========================================
    // PATH 3: Internet OFF + No Relay Available
    // LOCAL → RELAYING (Relay 1 ✓, ~1s) → Relay 2 ✕ (unavailable) → WAITING FOR CONNECTIVITY
    // §6b Honesty rule: NEVER advance past Relay 2 failure.
    // ==========================================
    const initialTs = new Date().toISOString();
    store.updateAlert(alertId, {
      status: "LOCAL",
      delivery_mode: "BLE_MESH",
      delivery_status_summary:
        "Internet offline. Emergency packet stored in local outbox, scanning for BLE peers...",
      delivery_path: [
        { node: "Patient Device", status: "success", timestamp: initialTs },
        { node: "Relay 1", status: "pending" },
        { node: "Relay 2", status: "pending" },
        { node: "Gateway", status: "pending" },
        { node: "Backend", status: "pending" },
        { node: "Caregiver Notification", status: "pending" },
      ],
      timeline: [
        {
          status: "LOCAL",
          timestamp: initialTs,
          note: "Internet offline: Emergency saved to local outbox.",
        },
      ],
    });

    // Step 1: Relay 1 ✓ (+1000ms)
    const t1 = setTimeout(() => {
      const current = store.getAlert(alertId);
      if (!current) return;
      if (current.status === "ACKNOWLEDGED" || current.status === "RESOLVED") return;

      const ts = new Date().toISOString();
      const updatedTimeline = [
        ...current.timeline,
        {
          status: "RELAYING" as AlertLifecycleState,
          timestamp: ts,
          note: "Relay 1 ✓: BLE mesh packet received by Relay 1.",
        },
      ];

      store.updateAlert(alertId, {
        status: "RELAYING",
        timeline: updatedTimeline,
        delivery_path: [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success", timestamp: ts },
          { node: "Relay 2", status: "pending" },
          { node: "Gateway", status: "pending" },
          { node: "Backend", status: "pending" },
          { node: "Caregiver Notification", status: "pending" },
        ],
        delivery_status_summary: "Relaying via Relay 1...",
      });
    }, 1000);
    timers.push(t1);

    // Step 2: Relay 2 ✕ (+2000ms) -> WAITING_FOR_CONNECTIVITY
    const t2 = setTimeout(() => {
      const current = store.getAlert(alertId);
      if (!current) return;
      if (current.status === "ACKNOWLEDGED" || current.status === "RESOLVED") return;

      const ts = new Date().toISOString();
      const updatedTimeline = [
        ...current.timeline,
        {
          status: "WAITING_FOR_CONNECTIVITY" as AlertLifecycleState,
          timestamp: ts,
          note: "Relay 2 ✕ unavailable: No mesh route to gateway found. Stored in outbox, waiting for connectivity.",
        },
      ];

      store.updateAlert(alertId, {
        status: "WAITING_FOR_CONNECTIVITY",
        timeline: updatedTimeline,
        delivery_path: [
          { node: "Patient Device", status: "success" },
          { node: "Relay 1", status: "success" },
          { node: "Relay 2", status: "failed", timestamp: ts, detail: "Unavailable" },
          { node: "Gateway", status: "pending", detail: "Not reached" },
          { node: "Backend", status: "pending", detail: "Waiting" },
          { node: "Caregiver Notification", status: "pending", detail: "Waiting" },
        ],
        delivery_status_summary:
          "Waiting for connectivity — Relay 2 unavailable. Offline mesh route pending.",
      });
    }, 2000);
    timers.push(t2);
  }

  activeTimers.set(alertId, timers);
  return alert;
}

export function advanceAlertState(
  alertId: string,
  newStatus: AlertLifecycleState,
  note?: string | undefined,
): Alert | undefined {
  const current = store.getAlert(alertId);
  if (!current) return undefined;

  const timestamp = new Date().toISOString();
  const updatedTimeline = [
    ...current.timeline,
    { status: newStatus, timestamp, note: note ?? `State transitioned to ${newStatus}` },
  ];

  return store.updateAlert(alertId, {
    status: newStatus,
    timeline: updatedTimeline,
  });
}

export function acknowledgeAlert(
  alertId: string,
  responderId: string = "cg_ravi_01",
): Alert | undefined {
  clearAlertTimers(alertId);
  const current = store.getAlert(alertId);
  if (!current) return undefined;

  const timestamp = new Date().toISOString();
  const acks = current.acknowledgments ? [...current.acknowledgments] : [];
  acks.push({ responder_id: responderId, timestamp });

  const updatedTimeline = [
    ...current.timeline,
    {
      status: "ACKNOWLEDGED" as AlertLifecycleState,
      timestamp,
      note: `Alert acknowledged by responder ${responderId}. Escalation paused.`,
    },
  ];

  return store.updateAlert(alertId, {
    status: "ACKNOWLEDGED",
    acknowledgments: acks,
    timeline: updatedTimeline,
  });
}

export function resolveAlert(
  alertId: string,
  responderId: string = "cg_ravi_01",
  resolutionNote: string = "Patient contacted and verified safe.",
): Alert | undefined {
  clearAlertTimers(alertId);
  const current = store.getAlert(alertId);
  if (!current) return undefined;

  const timestamp = new Date().toISOString();
  const updatedTimeline = [
    ...current.timeline,
    {
      status: "RESOLVED" as AlertLifecycleState,
      timestamp,
      note: `Alert resolved by responder ${responderId}: "${resolutionNote}"`,
    },
  ];

  return store.updateAlert(alertId, {
    status: "RESOLVED",
    resolution: {
      responder_id: responderId,
      resolution_note: resolutionNote,
      timestamp,
    },
    timeline: updatedTimeline,
  });
}

export function recordCallAction(alertId: string): Alert | undefined {
  const current = store.getAlert(alertId);
  if (!current) return undefined;

  const timestamp = new Date().toISOString();
  const actions = current.simulated_actions ? [...current.simulated_actions] : [];
  actions.push({
    type: "CALL_PATIENT",
    timestamp,
    status: "COMPLETED",
    note: "Simulated direct voice call placed to patient device.",
  });

  const updatedTimeline = [
    ...current.timeline,
    {
      status: current.status,
      timestamp,
      note: "Caregiver initiated emergency call to patient.",
    },
  ];

  return store.updateAlert(alertId, {
    simulated_actions: actions,
    timeline: updatedTimeline,
  });
}

export function recordContactCaregiverAction(alertId: string): Alert | undefined {
  const current = store.getAlert(alertId);
  if (!current) return undefined;

  const timestamp = new Date().toISOString();
  const actions = current.simulated_actions ? [...current.simulated_actions] : [];
  actions.push({
    type: "CONTACT_CAREGIVER",
    timestamp,
    status: "COMPLETED",
    note: "Simulated push notification and SMS sent to primary caregiver.",
  });

  const updatedTimeline = [
    ...current.timeline,
    {
      status: current.status,
      timestamp,
      note: "Outreach notification sent to designated caregiver.",
    },
  ];

  return store.updateAlert(alertId, {
    simulated_actions: actions,
    timeline: updatedTimeline,
  });
}
