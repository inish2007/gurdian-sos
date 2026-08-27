/**
 * AI Guardian - Backend Persistence Schema & Type Definitions
 * Enforcing UTC timestamps, stable prefixed identifiers, and explicit state machines.
 */

export type UserRole = "PATIENT" | "CAREGIVER" | "RESPONDER" | "ADMIN";
export type UserMode = "ELDERLY" | "PREGNANCY" | "GENERAL";

export type EventType =
  | "FALL_DETECTED"
  | "HIGH_HEART_RATE"
  | "LOW_SPO2"
  | "MANUAL_SOS"
  | "NORMAL"
  | "UNKNOWN";

export type EventSource = "INTERNET" | "BLE_MESH" | "GATEWAY" | "SIMULATOR";

export type RiskStatus = "SAFE" | "WARNING" | "EMERGENCY";

export type InterventionStatus =
  | "PENDING"
  | "OK"
  | "HELP"
  | "NO_RESPONSE"
  | "CANCELLED";

export type AlertStatus =
  | "CREATED"
  | "ESCALATING"
  | "PENDING_ACK"
  | "ACKNOWLEDGED"
  | "RESOLVED";

export type AlertUrgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type TransportType =
  | "INTERNET"
  | "BLE_MESH"
  | "GATEWAY"
  | "FCM"
  | "SMS"
  | "NOSTR";

export type DeliveryStatus =
  | "PENDING"
  | "FORWARDED"
  | "DELIVERED"
  | "FAILED"
  | "EXPIRED";

export type AlertActionType =
  | "CALL_PATIENT"
  | "CONTACT_CAREGIVER"
  | "DISPATCH_RESPONDER"
  | "ACKNOWLEDGE"
  | "RESOLVE"
  | "NOTE"
  | "SIMULATED_CALL";

export type TimelineStage =
  | "EVENT_DETECTED"
  | "RISK_EVALUATED"
  | "INTERVENTION_STARTED"
  | "INTERVENTION_RESPONDED"
  | "ALERT_CREATED"
  | "ESCALATING"
  | "ACKNOWLEDGED"
  | "ACTION_PERFORMED"
  | "MEDICATION_LOGGED"
  | "RESOLVED";

// 1. Users
export interface UserRecord {
  id: string; // usr_...
  name: string;
  role: UserRole;
  mode: UserMode;
  language: string;
  phone?: string | null;
  caregiver_ids: string[];
  responder_ids: string[];
  created_at: string; // UTC ISO-8601
  updated_at: string;
}

// 2. Events (with idempotency support via client_event_id)
export interface EventRecord {
  id: string; // evt_...
  client_event_id?: string | null; // Unique client idempotency key
  user_id: string; // FK -> users.id
  event_type: EventType;
  confidence: number;
  heart_rate?: number | null;
  spo2?: number | null;
  activity?: string | null;
  location_label?: string | null;
  location_lat?: number | null;
  location_lng?: number | null;
  location_accuracy_m?: number | null;
  voice_response?: string | null;
  source: EventSource;
  raw_payload?: Record<string, unknown> | null;
  event_timestamp: string; // UTC ISO-8601
  created_at: string; // UTC ISO-8601
}

// 3. Stored Risk Assessments
export interface RiskAssessmentRecord {
  id: string; // rsk_...
  event_id: string; // FK -> events.id
  user_id: string; // FK -> users.id
  risk_score: number; // 0..100
  status: RiskStatus;
  reasons: string[];
  intervention_required: boolean;
  evaluated_at: string;
  created_at: string;
}

// 4. Interventions ("Are you okay?" cycle)
export interface InterventionRecord {
  id: string; // int_...
  event_id: string; // FK -> events.id
  user_id: string; // FK -> users.id
  status: InterventionStatus;
  prompt_message: string;
  timer_seconds: number;
  response_value?: "OK" | "HELP" | "NO_RESPONSE" | null;
  responded_at?: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

// 5. Alerts
export interface AlertRecord {
  id: string; // alt_...
  event_id: string; // FK -> events.id
  user_id: string; // FK -> users.id
  risk_assessment_id?: string | null; // FK -> risk_assessments.id
  intervention_id?: string | null; // FK -> interventions.id
  status: AlertStatus;
  urgency: AlertUrgency;
  escalation_level: number;
  assigned_responders: string[];
  created_at: string;
  escalated_at?: string | null;
  acknowledged_at?: string | null;
  resolved_at?: string | null;
  updated_at: string;
}

// 6. Alert Acknowledgments
export interface AlertAcknowledgmentRecord {
  id: string; // ack_...
  alert_id: string; // FK -> alerts.id
  responder_id: string; // FK -> users.id
  responder_name?: string | null;
  note?: string | null;
  acknowledged_at: string;
  created_at: string;
}

// 7. Alert Actions (Caregiver actions / outreach)
export interface AlertActionRecord {
  id: string; // act_...
  alert_id: string; // FK -> alerts.id
  actor_id: string; // FK -> users.id
  action_type: AlertActionType;
  is_simulated: boolean;
  payload?: Record<string, unknown> | null;
  result?: string | null;
  performed_at: string;
  created_at: string;
}

// 8. Delivery Attempts (Transport telemetry)
export interface DeliveryAttemptRecord {
  id: string; // del_...
  alert_id?: string | null; // FK -> alerts.id
  event_id?: string | null; // FK -> events.id
  transport: TransportType;
  packet_id?: string | null;
  relay_id?: string | null;
  gateway_id?: string | null;
  status: DeliveryStatus;
  error_message?: string | null;
  attempted_at: string;
  created_at: string;
}

// 9. Timeline / Audit Log Entries
export interface TimelineEntryRecord {
  id: string; // tml_...
  alert_id?: string | null; // FK -> alerts.id
  event_id?: string | null; // FK -> events.id
  user_id: string; // FK -> users.id
  actor_id?: string | null; // FK -> users.id
  stage: TimelineStage;
  title: string;
  description?: string | null;
  metadata: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
}

// 10. Idempotency Keys
export interface IdempotencyKeyRecord {
  id: string; // idm_...
  key: string;
  target_type: "EVENT" | "ALERT" | "INTERVENTION" | "ACTION";
  target_id: string;
  response_body?: Record<string, unknown> | null;
  response_status?: number | null;
  created_at: string;
  expires_at?: string | null;
}

// 11. Medication Schedules (CONTEXT.md §3)
export type DoseStatus = "TAKEN" | "MISSED" | "SKIPPED" | "PENDING";
export type DoseSource = "web" | "expo" | "voice";

export interface MedicationRecord {
  id: string; // med_...
  user_id: string; // FK -> users.id
  name: string;
  dosage: string;
  times: string[]; // e.g. ["08:00", "20:00"]
  timezone: string; // e.g. "Asia/Kolkata"
  active: boolean;
  critical: boolean;
  created_at: string; // UTC ISO-8601
  updated_at: string;
}

// 12. Medication Dose Events (CONTEXT.md §3)
export interface MedicationDoseRecord {
  id: string; // dos_...
  schedule_id: string; // FK -> medications.id
  user_id: string; // FK -> users.id
  scheduled_for: string; // UTC ISO-8601
  status: DoseStatus;
  responded_at?: string | null;
  source: DoseSource;
  created_at: string; // UTC ISO-8601
}

