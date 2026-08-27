import { z } from "zod";
import type { PatientEventInput, RiskAssessment } from "@/lib/integration/trackA";

const LocationSchema = z.object({
  lat: z.number({ required_error: "Latitude is required in location" }),
  lng: z.number({ required_error: "Longitude is required in location" }),
  accuracy_m: z.number().optional(),
  accuracyM: z.number().optional(),
});

const RiskPayloadSchema = z.object({
  score: z.number().min(0).max(100).optional(),
  risk_score: z.number().min(0).max(100).optional(),
  riskScore: z.number().min(0).max(100).optional(),
  status: z.enum(["SAFE", "WARNING", "EMERGENCY"]).optional(),
  reasons: z.array(z.string()).optional(),
  timestamp: z.string().optional(),
}).refine(
  (data) => data.score !== undefined || data.risk_score !== undefined || data.riskScore !== undefined,
  { message: "Risk assessment requires a score (score or risk_score)", path: ["score"] }
);

export const PostEventPayloadSchema = z.object({
  // Event Type (required)
  type: z.string({ required_error: "Event type is required" }).min(1, "Event type cannot be empty").optional(),
  event_type: z.string().min(1, "Event type cannot be empty").optional(),
  eventType: z.string().min(1, "Event type cannot be empty").optional(),

  // Identifiers
  client_event_id: z.string().optional(),
  clientEventId: z.string().optional(),
  user_id: z.string().optional(),
  userId: z.string().optional(),

  // Vitals & Sensors
  confidence: z.number().min(0).max(1).optional(),
  heart_rate: z.number().int().min(0).max(300).optional(),
  heartRate: z.number().int().min(0).max(300).optional(),
  spo2: z.number().int().min(0).max(100).optional(),
  spO2: z.number().int().min(0).max(100).optional(),
  activity: z.string().optional(),

  // Location
  location_label: z.string().optional(),
  locationLabel: z.string().optional(),
  location: LocationSchema.optional(),

  // Response & Context
  voice_response: z.string().optional(),
  voiceResponse: z.string().optional(),
  source: z.enum(["INTERNET", "BLE_MESH", "GATEWAY", "SIMULATOR"]).optional(),
  timestamp: z.string().optional(),
  event_timestamp: z.string().optional(),
  eventTimestamp: z.string().optional(),

  // Optional Risk Payload passed from client/Track A
  risk: RiskPayloadSchema.optional(),
  risk_assessment: RiskPayloadSchema.optional(),
  riskAssessment: RiskPayloadSchema.optional(),
}).refine(
  (data) => Boolean(data.type || data.event_type || data.eventType),
  { message: "Event type is required (type, event_type, or eventType)", path: ["type"] }
);

export type RawPostEventPayload = z.infer<typeof PostEventPayloadSchema>;

export interface NormalizedEventIngestion {
  eventInput: PatientEventInput;
  riskAssessment?: RiskAssessment;
}

/**
 * Normalizes incoming payload (handling both snake_case and camelCase) to our internal contract.
 */
export function normalizeEventPayload(raw: RawPostEventPayload): NormalizedEventIngestion {
  const eventType = raw.type ?? raw.event_type ?? raw.eventType ?? "UNKNOWN";
  const clientEventId = raw.client_event_id ?? raw.clientEventId;
  const userId = raw.user_id ?? raw.userId ?? "usr_grandma_demo";
  const heartRate = raw.heart_rate ?? raw.heartRate;
  const spo2 = raw.spo2 ?? raw.spO2;
  const locationLabel = raw.location_label ?? raw.locationLabel;
  const voiceResponse = raw.voice_response ?? raw.voiceResponse;
  const timestamp = raw.timestamp ?? raw.event_timestamp ?? raw.eventTimestamp ?? new Date().toISOString();

  let location: PatientEventInput["location"] = undefined;
  if (raw.location) {
    const accuracy = raw.location.accuracy_m ?? raw.location.accuracyM;
    location = {
      lat: raw.location.lat,
      lng: raw.location.lng,
      ...(accuracy !== undefined ? { accuracy_m: accuracy } : {}),
    };
  }

  const eventInput: PatientEventInput = {
    type: eventType,
    user_id: userId,
    confidence: raw.confidence ?? 1.0,
    timestamp,
    source: raw.source ?? "INTERNET",
    ...(clientEventId ? { client_event_id: clientEventId } : {}),
    ...(heartRate !== undefined ? { heart_rate: heartRate } : {}),
    ...(spo2 !== undefined ? { spo2 } : {}),
    ...(raw.activity ? { activity: raw.activity } : {}),
    ...(locationLabel ? { location_label: locationLabel } : {}),
    ...(location ? { location } : {}),
    ...(voiceResponse ? { voice_response: voiceResponse as "OK" | "HELP" | "NO_RESPONSE" } : {}),
  };

  const rawRisk = raw.risk ?? raw.risk_assessment ?? raw.riskAssessment;
  let riskAssessment: RiskAssessment | undefined = undefined;

  if (rawRisk) {
    const score = rawRisk.score ?? rawRisk.risk_score ?? rawRisk.riskScore ?? 0;
    const status = rawRisk.status ?? (score >= 60 ? "EMERGENCY" : score >= 30 ? "WARNING" : "SAFE");
    riskAssessment = {
      score,
      status,
      reasons: rawRisk.reasons ?? [],
      timestamp: rawRisk.timestamp ?? timestamp,
    };
  }

  const result: NormalizedEventIngestion = {
    eventInput,
  };

  if (riskAssessment) {
    result.riskAssessment = riskAssessment;
  }

  return result;
}
