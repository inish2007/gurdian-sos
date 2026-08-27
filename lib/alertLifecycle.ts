import { store, type Alert, type AlertLifecycleState, type DeliveryPathNode } from "./store";

export const LIFECYCLE_STEPS: AlertLifecycleState[] = [
  "ALERT_CREATED",
  "DELIVERY_PENDING",
  "RELAYING/UPLOADING",
  "BACKEND_RECEIVED",
  "CAREGIVER_NOTIFIED",
  "ACKNOWLEDGED",
  "RESOLVED",
];

const AUTO_ADVANCE_SCHEDULE: Array<{
  status: AlertLifecycleState;
  delayMs: number;
  note: string;
  updateDeliveryPath?: (nodes: DeliveryPathNode[], timestamp: string) => DeliveryPathNode[];
}> = [
  {
    status: "DELIVERY_PENDING",
    delayMs: 600,
    note: "Transport manager preparing emergency packet for dispatch.",
    updateDeliveryPath: (_nodes, ts) => [
      { node: "Patient Device", status: "success", timestamp: ts },
      { node: "Relay 1", status: "pending" },
      { node: "Gateway", status: "pending" },
      { node: "Backend", status: "pending" },
      { node: "Caregiver Notification", status: "pending" },
    ],
  },
  {
    status: "RELAYING/UPLOADING",
    delayMs: 1300,
    note: "Transmitting emergency packet over internet uplink.",
    updateDeliveryPath: (_nodes, ts) => [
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
    updateDeliveryPath: (_nodes, ts) => [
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
    updateDeliveryPath: (_nodes, ts) => [
      { node: "Patient Device", status: "success" },
      { node: "Relay 1", status: "skipped", detail: "Direct internet uplink" },
      { node: "Gateway", status: "success" },
      { node: "Backend", status: "success" },
      { node: "Caregiver Notification", status: "success", timestamp: ts },
    ],
  },
];

const activeTimers = new Map<string, NodeJS.Timeout[]>();

export function clearAlertTimers(alertId: string): void {
  const timers = activeTimers.get(alertId);
  if (timers) {
    timers.forEach((t) => clearTimeout(t));
    activeTimers.delete(alertId);
  }
}

export function startAlertLifecycle(alertId: string): Alert | undefined {
  const alert = store.getAlert(alertId);
  if (!alert) return undefined;

  clearAlertTimers(alertId);
  const timers: NodeJS.Timeout[] = [];

  for (const step of AUTO_ADVANCE_SCHEDULE) {
    const timer = setTimeout(() => {
      const current = store.getAlert(alertId);
      if (!current) return;

      // If user acknowledged, resolved, or already past this step, don't revert
      if (current.status === "ACKNOWLEDGED" || current.status === "RESOLVED") {
        return;
      }

      const timestamp = new Date().toISOString();
      const updatedTimeline = [
        ...current.timeline,
        { status: step.status, timestamp, note: step.note },
      ];

      const updatedDeliveryPath = step.updateDeliveryPath
        ? step.updateDeliveryPath(current.delivery_path ?? [], timestamp)
        : current.delivery_path;

      store.updateAlert(alertId, {
        status: step.status,
        timeline: updatedTimeline,
        delivery_path: updatedDeliveryPath,
      });
    }, step.delayMs);

    timers.push(timer);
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
