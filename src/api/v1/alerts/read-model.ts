import { db } from "@/db";
import type { AlertRecord } from "@/db";

export interface CaregiverAlertSummary {
  alert_id: string;
  user_id: string;
  patient_name: string;
  event_id: string;
  event_type: string;
  event_timestamp: string;
  status: string;
  urgency: string;
  escalation_level: number;
  vitals: {
    heart_rate: number | null;
    spo2: number | null;
    activity: string | null;
  };
  location: {
    label: string | null;
    lat: number | null;
    lng: number | null;
    accuracy_m: number | null;
  };
  risk: {
    score: number;
    status: string;
    reasons: string[];
  } | null;
  intervention_response: string | null;
  created_at: string;
  updated_at: string;
}

export interface CaregiverAlertDetailModel {
  alert_id: string;
  status: string;
  patient: {
    id: string;
    name: string;
    mode: string;
    language: string;
    phone: string | null;
    caregivers: string[];
    responders: string[];
  };
  event: {
    id: string;
    type: string;
    timestamp: string;
    confidence: number;
    source: string;
  };
  vitals: {
    heart_rate: number | null;
    spo2: number | null;
    activity: string | null;
  };
  location: {
    label: string | null;
    lat: number | null;
    lng: number | null;
    accuracy_m: number | null;
    is_available: boolean;
  };
  risk: {
    score: number;
    status: string;
    reasons: string[];
    evaluated_at: string;
  } | null;
  intervention: {
    id: string;
    status: string;
    prompt_message: string;
    timer_seconds: number;
    response: string | null;
    responded_at: string | null;
    expires_at: string;
  } | null;
  alert: {
    id: string;
    status: string;
    urgency: string;
    escalation_level: number;
    assigned_responders: string[];
    created_at: string;
    escalated_at: string | null;
    acknowledged_at: string | null;
    resolved_at: string | null;
    updated_at: string;
  };
  delivery: {
    attempts: Array<{
      id: string;
      transport: string;
      status: string;
      packet_id: string | null;
      relay_id: string | null;
      gateway_id: string | null;
      attempted_at: string;
    }>;
    latest_transport: string | null;
    latest_status: string | null;
  };
  acknowledgments: Array<{
    id: string;
    responder_id: string;
    responder_name: string | null;
    note: string | null;
    acknowledged_at: string;
  }>;
  actions: Array<{
    id: string;
    actor_id: string;
    action_type: string;
    is_simulated: boolean;
    result: string | null;
    performed_at: string;
  }>;
  resolution: {
    is_resolved: boolean;
    resolved_at: string | null;
  };
  timeline: Array<{
    id: string;
    stage: string;
    title: string;
    description: string | null;
    metadata: Record<string, unknown>;
    occurred_at: string;
  }>;
  medications: {
    schedules: Array<{
      id: string;
      name: string;
      dosage: string;
      times: string[];
      timezone: string;
      active: boolean;
      critical: boolean;
    }>;
    recent_doses: Array<{
      id: string;
      schedule_id: string;
      scheduled_for: string;
      status: string;
      responded_at: string | null;
      source: string;
    }>;
  };
}

/**
 * Builds a joined Caregiver Read Model for a single alert.
 */
export function buildCaregiverAlertDetail(alert: AlertRecord): CaregiverAlertDetailModel {
  const user = db.getUser(alert.user_id) ?? {
    id: alert.user_id,
    name: "Grandma",
    role: "PATIENT" as const,
    mode: "ELDERLY" as const,
    language: "en",
    phone: "+15551234567",
    caregiver_ids: ["usr_caregiver_01", "usr_caregiver_02"],
    responder_ids: ["usr_asha_01"],
    created_at: alert.created_at,
    updated_at: alert.updated_at,
  };

  const event = db.getEvent(alert.event_id) ?? {
    id: alert.event_id,
    user_id: alert.user_id,
    event_type: "FALL_DETECTED" as const,
    confidence: 1.0,
    source: "INTERNET" as const,
    event_timestamp: alert.created_at,
    created_at: alert.created_at,
  };

  const riskRecord =
    (alert.risk_assessment_id ? db.riskAssessments.get(alert.risk_assessment_id) : undefined) ??
    db.getRiskAssessmentByEventId(alert.event_id);

  const interventionRecord =
    (alert.intervention_id ? db.getIntervention(alert.intervention_id) : undefined) ??
    Array.from(db.interventions.values()).find((i) => i.event_id === alert.event_id);

  const deliveryAttempts = db.getDeliveryAttemptsByAlert(alert.id);
  const latestDelivery = deliveryAttempts[deliveryAttempts.length - 1];

  const acks = db.getAcknowledgmentsByAlert(alert.id);
  const actions = db.getActionsByAlert(alert.id);
  const timeline = db.getTimelineByAlert(alert.id);

  const hasLocation = Boolean(
    event.location_lat !== null &&
    event.location_lat !== undefined &&
    event.location_lng !== null &&
    event.location_lng !== undefined
  );

  return {
    alert_id: alert.id,
    status: alert.status,
    patient: {
      id: user.id,
      name: user.name,
      mode: user.mode,
      language: user.language,
      phone: user.phone ?? null,
      caregivers: user.caregiver_ids,
      responders: user.responder_ids,
    },
    event: {
      id: event.id,
      type: event.event_type,
      timestamp: event.event_timestamp,
      confidence: event.confidence,
      source: event.source,
    },
    vitals: {
      heart_rate: event.heart_rate ?? null,
      spo2: event.spo2 ?? null,
      activity: event.activity ?? null,
    },
    location: {
      label: event.location_label ?? null,
      lat: event.location_lat ?? null,
      lng: event.location_lng ?? null,
      accuracy_m: event.location_accuracy_m ?? null,
      is_available: hasLocation,
    },
    risk: riskRecord
      ? {
          score: riskRecord.risk_score,
          status: riskRecord.status,
          reasons: riskRecord.reasons,
          evaluated_at: riskRecord.evaluated_at,
        }
      : null,
    intervention: interventionRecord
      ? {
          id: interventionRecord.id,
          status: interventionRecord.status,
          prompt_message: interventionRecord.prompt_message,
          timer_seconds: interventionRecord.timer_seconds,
          response: interventionRecord.response_value ?? null,
          responded_at: interventionRecord.responded_at ?? null,
          expires_at: interventionRecord.expires_at,
        }
      : null,
    alert: {
      id: alert.id,
      status: alert.status,
      urgency: alert.urgency,
      escalation_level: alert.escalation_level,
      assigned_responders: alert.assigned_responders,
      created_at: alert.created_at,
      escalated_at: alert.escalated_at ?? null,
      acknowledged_at: alert.acknowledged_at ?? null,
      resolved_at: alert.resolved_at ?? null,
      updated_at: alert.updated_at,
    },
    delivery: {
      attempts: deliveryAttempts.map((d) => ({
        id: d.id,
        transport: d.transport,
        status: d.status,
        packet_id: d.packet_id ?? null,
        relay_id: d.relay_id ?? null,
        gateway_id: d.gateway_id ?? null,
        attempted_at: d.attempted_at,
      })),
      latest_transport: latestDelivery?.transport ?? event.source,
      latest_status: latestDelivery?.status ?? "DELIVERED",
    },
    acknowledgments: acks.map((a) => ({
      id: a.id,
      responder_id: a.responder_id,
      responder_name: a.responder_name ?? null,
      note: a.note ?? null,
      acknowledged_at: a.acknowledged_at,
    })),
    actions: actions.map((act) => ({
      id: act.id,
      actor_id: act.actor_id,
      action_type: act.action_type,
      is_simulated: act.is_simulated,
      result: act.result ?? null,
      performed_at: act.performed_at,
    })),
    resolution: {
      is_resolved: alert.status === "RESOLVED",
      resolved_at: alert.resolved_at ?? null,
    },
    timeline: timeline.map((t) => ({
      id: t.id,
      stage: t.stage,
      title: t.title,
      description: t.description ?? null,
      metadata: t.metadata,
      occurred_at: t.occurred_at,
    })),
    medications: {
      schedules: db.listMedicationsByUser(alert.user_id).map((m) => ({
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        times: m.times,
        timezone: m.timezone,
        active: m.active,
        critical: m.critical,
      })),
      recent_doses: db.listMedicationDosesByUser(alert.user_id, 20).map((d) => ({
        id: d.id,
        schedule_id: d.schedule_id,
        scheduled_for: d.scheduled_for,
        status: d.status,
        responded_at: d.responded_at ?? null,
        source: d.source,
      })),
    },
  };
}

/**
 * Builds a summary model for an alert suitable for list views.
 */
export function buildCaregiverAlertSummary(alert: AlertRecord): CaregiverAlertSummary {
  const user = db.getUser(alert.user_id);
  const event = db.getEvent(alert.event_id);
  const risk = db.getRiskAssessmentByEventId(alert.event_id);
  const intervention = Array.from(db.interventions.values()).find((i) => i.event_id === alert.event_id);

  return {
    alert_id: alert.id,
    user_id: alert.user_id,
    patient_name: user?.name ?? "Grandma",
    event_id: alert.event_id,
    event_type: event?.event_type ?? "EMERGENCY",
    event_timestamp: event?.event_timestamp ?? alert.created_at,
    status: alert.status,
    urgency: alert.urgency,
    escalation_level: alert.escalation_level,
    vitals: {
      heart_rate: event?.heart_rate ?? null,
      spo2: event?.spo2 ?? null,
      activity: event?.activity ?? null,
    },
    location: {
      label: event?.location_label ?? null,
      lat: event?.location_lat ?? null,
      lng: event?.location_lng ?? null,
      accuracy_m: event?.location_accuracy_m ?? null,
    },
    risk: risk
      ? {
          score: risk.risk_score,
          status: risk.status,
          reasons: risk.reasons,
        }
      : null,
    intervention_response: intervention?.response_value ?? null,
    created_at: alert.created_at,
    updated_at: alert.updated_at,
  };
}
