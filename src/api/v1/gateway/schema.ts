import { z } from "zod";

const GatewayLocationSchema = z.object({
  lat: z.number({ required_error: "Latitude is required in location" }),
  lng: z.number({ required_error: "Longitude is required in location" }),
  accuracy_m: z.number().optional(),
  accuracyM: z.number().optional(),
});

export const GatewayPacketSchema = z.object({
  // Packet Identifiers
  packet_id: z.string({ required_error: "packet_id is required" }).min(1, "packet_id cannot be empty").optional(),
  packetId: z.string().min(1).optional(),
  client_event_id: z.string().optional(),
  clientEventId: z.string().optional(),
  event_id: z.string().optional(),
  eventId: z.string().optional(),

  // Minimal PII Pseudonym / User
  sender_pseudonym: z.string().optional(),
  senderPseudonym: z.string().optional(),
  user_id: z.string().optional(),
  userId: z.string().optional(),

  // Event Context
  event_type: z.string().min(1, "event_type cannot be empty").optional(),
  eventType: z.string().min(1).optional(),
  type: z.string().min(1).optional(),
  urgency: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  confidence: z.number().min(0).max(1).optional(),

  // Sensors & Location
  heart_rate: z.number().int().min(0).max(300).optional(),
  heartRate: z.number().int().min(0).max(300).optional(),
  spo2: z.number().int().min(0).max(100).optional(),
  location: GatewayLocationSchema.optional(),

  // State & Outcome
  response_state: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  responseState: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  voice_response: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),

  // Routing Telemetry
  relay_id: z.string().optional(),
  relayId: z.string().optional(),
  gateway_id: z.string().optional(),
  gatewayId: z.string().optional(),

  // Expiry & TTL
  timestamp: z.string().optional(),
  expires_at: z.string().optional(),
  expiresAt: z.string().optional(),
  ttl_seconds: z.number().min(1).optional(),
  ttlSeconds: z.number().min(1).optional(),
  max_age_seconds: z.number().min(1).optional(),
  maxAgeSeconds: z.number().min(1).optional(),
}).refine(
  (data) => Boolean(data.packet_id || data.packetId || data.client_event_id || data.clientEventId || data.event_id || data.eventId),
  { message: "packet_id or client_event_id is required", path: ["packet_id"] }
).refine(
  (data) => Boolean(data.event_type || data.eventType || data.type),
  { message: "event_type is required", path: ["event_type"] }
);

export type RawGatewayPacket = z.infer<typeof GatewayPacketSchema>;

export interface NormalizedGatewayPacket {
  packetId: string;
  clientEventId: string;
  userId: string;
  eventType: string;
  urgency: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  confidence: number;
  heartRate?: number;
  spo2?: number;
  location?: {
    lat: number;
    lng: number;
    accuracy_m?: number;
  };
  responseState: "OK" | "HELP" | "NO_RESPONSE";
  relayId?: string;
  gatewayId?: string;
  timestamp: string;
  expiresAt: string;
  isExpired: boolean;
}

/**
 * Normalizes gateway packet and evaluates expiry (TTL / expires_at).
 * Default TTL if not provided: 15 minutes (900 seconds).
 */
export function normalizeAndValidateGatewayPacket(raw: RawGatewayPacket): NormalizedGatewayPacket {
  const packetId = raw.packet_id ?? raw.packetId ?? raw.client_event_id ?? raw.clientEventId ?? raw.event_id ?? raw.eventId ?? "pkt_unknown";
  const clientEventId = raw.client_event_id ?? raw.clientEventId ?? raw.event_id ?? raw.eventId ?? packetId;
  const eventType = raw.event_type ?? raw.eventType ?? raw.type ?? "FALL_DETECTED";

  // Pseudonym resolution (minimizes PII over BLE mesh)
  const pseudonym = raw.sender_pseudonym ?? raw.senderPseudonym;
  const userId = raw.user_id ?? raw.userId ?? (pseudonym ? `usr_${pseudonym}` : "usr_grandma_demo");

  const timestamp = raw.timestamp ?? new Date().toISOString();
  const packetTime = new Date(timestamp).getTime();

  // Expiry calculation
  const ttlSeconds = raw.ttl_seconds ?? raw.ttlSeconds ?? raw.max_age_seconds ?? raw.maxAgeSeconds ?? 900; // default 15 mins
  let expiresAt = raw.expires_at ?? raw.expiresAt;

  if (!expiresAt) {
    expiresAt = new Date(packetTime + ttlSeconds * 1000).toISOString();
  }

  const expiryTime = new Date(expiresAt).getTime();
  const now = Date.now();
  const isExpired = isNaN(expiryTime) || expiryTime <= now;

  const responseState =
    raw.response_state ??
    raw.responseState ??
    raw.voice_response ??
    "NO_RESPONSE";

  let location: NormalizedGatewayPacket["location"] = undefined;
  if (raw.location) {
    const accuracy = raw.location.accuracy_m ?? raw.location.accuracyM;
    location = {
      lat: raw.location.lat,
      lng: raw.location.lng,
      ...(accuracy !== undefined ? { accuracy_m: accuracy } : {}),
    };
  }

  const heartRate = raw.heart_rate ?? raw.heartRate;
  const relayId = raw.relay_id ?? raw.relayId;
  const gatewayId = raw.gateway_id ?? raw.gatewayId;

  return {
    packetId,
    clientEventId,
    userId,
    eventType,
    urgency: raw.urgency ?? "HIGH",
    confidence: raw.confidence ?? 1.0,
    ...(heartRate !== undefined ? { heartRate } : {}),
    ...(raw.spo2 !== undefined ? { spo2: raw.spo2 } : {}),
    ...(location ? { location } : {}),
    responseState,
    ...(relayId ? { relayId } : {}),
    ...(gatewayId ? { gatewayId } : {}),
    timestamp,
    expiresAt,
    isExpired,
  };
}
