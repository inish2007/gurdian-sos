import type { EventRecord, RiskAssessmentRecord, EventType, RiskStatus, EventSource } from "@/db/schema";
import { generatePrefixedId } from "@/db/id";

/**
 * Shared Contract Shapes (CONTEXT.md Section 4)
 * DO NOT modify or alter these contract shapes.
 */

export interface RiskAssessment {
  score: number; // 0..100
  status: "SAFE" | "WARNING" | "EMERGENCY";
  reasons: string[];
  timestamp?: string;
}

export interface PatientLocation {
  lat: number;
  lng: number;
  accuracy_m?: number;
}

export interface PatientEventInput {
  client_event_id?: string;
  user_id?: string;
  type: "FALL_DETECTED" | "HIGH_HEART_RATE" | "LOW_SPO2" | "MANUAL_SOS" | "NORMAL" | string;
  confidence?: number;
  heart_rate?: number;
  spo2?: number;
  activity?: string;
  location_label?: string;
  location?: PatientLocation;
  voice_response?: "OK" | "HELP" | "NO_RESPONSE" | null;
  timestamp?: string;
  source?: "INTERNET" | "BLE_MESH" | "GATEWAY" | "SIMULATOR";
}

/**
 * Adapter: Maps shared PatientEventInput to internal database EventRecord.
 */
export function mapPatientEventInputToRecord(
  input: PatientEventInput,
  defaultUserId = "usr_grandma_demo",
  idOverride?: string
): EventRecord {
  const now = new Date().toISOString();
  const eventTimestamp = input.timestamp ?? now;

  return {
    id: idOverride ?? generatePrefixedId("evt"),
    client_event_id: input.client_event_id ?? null,
    user_id: input.user_id ?? defaultUserId,
    event_type: (input.type as EventType) || "UNKNOWN",
    confidence: typeof input.confidence === "number" ? input.confidence : 1.0,
    heart_rate: input.heart_rate ?? null,
    spo2: input.spo2 ?? null,
    activity: input.activity ?? null,
    location_label: input.location_label ?? null,
    location_lat: input.location?.lat ?? null,
    location_lng: input.location?.lng ?? null,
    location_accuracy_m: input.location?.accuracy_m ?? null,
    voice_response: input.voice_response ?? null,
    source: (input.source as EventSource) || "INTERNET",
    raw_payload: input as unknown as Record<string, unknown>,
    event_timestamp: eventTimestamp,
    created_at: now,
  };
}

/**
 * Adapter: Maps database EventRecord to shared PatientEventInput.
 */
export function mapRecordToPatientEventInput(record: EventRecord): PatientEventInput {
  const result: PatientEventInput = {
    user_id: record.user_id,
    type: record.event_type,
    confidence: record.confidence,
    timestamp: record.event_timestamp,
    source: record.source,
  };

  if (record.client_event_id !== null && record.client_event_id !== undefined) {
    result.client_event_id = record.client_event_id;
  }
  if (record.heart_rate !== null && record.heart_rate !== undefined) {
    result.heart_rate = record.heart_rate;
  }
  if (record.spo2 !== null && record.spo2 !== undefined) {
    result.spo2 = record.spo2;
  }
  if (record.activity !== null && record.activity !== undefined) {
    result.activity = record.activity;
  }
  if (record.location_label !== null && record.location_label !== undefined) {
    result.location_label = record.location_label;
  }
  if (
    record.location_lat !== null &&
    record.location_lat !== undefined &&
    record.location_lng !== null &&
    record.location_lng !== undefined
  ) {
    const loc: PatientLocation = {
      lat: record.location_lat,
      lng: record.location_lng,
    };
    if (record.location_accuracy_m !== null && record.location_accuracy_m !== undefined) {
      loc.accuracy_m = record.location_accuracy_m;
    }
    result.location = loc;
  }
  if (record.voice_response !== null && record.voice_response !== undefined) {
    result.voice_response = record.voice_response as "OK" | "HELP" | "NO_RESPONSE";
  }

  return result;
}

/**
 * Adapter: Maps shared RiskAssessment to internal database RiskAssessmentRecord.
 */
export function mapRiskAssessmentToRecord(
  risk: RiskAssessment,
  eventId: string,
  userId: string,
  idOverride?: string
): RiskAssessmentRecord {
  const now = new Date().toISOString();
  return {
    id: idOverride ?? generatePrefixedId("rsk"),
    event_id: eventId,
    user_id: userId,
    risk_score: Math.max(0, Math.min(100, Math.round(risk.score))),
    status: (risk.status as RiskStatus) || "SAFE",
    reasons: Array.isArray(risk.reasons) ? risk.reasons : [],
    intervention_required: risk.status === "EMERGENCY" || risk.score >= 60,
    evaluated_at: risk.timestamp ?? now,
    created_at: now,
  };
}

/**
 * Adapter: Maps database RiskAssessmentRecord to shared RiskAssessment.
 */
export function mapRecordToRiskAssessment(record: RiskAssessmentRecord): RiskAssessment {
  return {
    score: record.risk_score,
    status: record.status,
    reasons: record.reasons,
    timestamp: record.evaluated_at,
  };
}
