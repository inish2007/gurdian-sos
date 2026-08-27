import { z } from "zod";

export const InterventionResponseSchema = z.object({
  response: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  response_value: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  responseValue: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  voice_response: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  voiceResponse: z.enum(["OK", "HELP", "NO_RESPONSE"]).optional(),
  user_id: z.string().optional(),
  userId: z.string().optional(),
  event_id: z.string().optional(),
  eventId: z.string().optional(),
  note: z.string().optional(),
}).refine(
  (data) =>
    Boolean(
      data.response ||
      data.response_value ||
      data.responseValue ||
      data.voice_response ||
      data.voiceResponse
    ),
  {
    message: "A valid response ('OK', 'HELP', or 'NO_RESPONSE') is required",
    path: ["response"],
  }
);

export type RawInterventionResponsePayload = z.infer<typeof InterventionResponseSchema>;

export function normalizeInterventionResponse(
  raw: RawInterventionResponsePayload
): {
  response: "OK" | "HELP" | "NO_RESPONSE";
  userId?: string;
  eventId?: string;
  note?: string;
} {
  const response =
    raw.response ??
    raw.response_value ??
    raw.responseValue ??
    raw.voice_response ??
    raw.voiceResponse ??
    "NO_RESPONSE";

  const userId = raw.user_id ?? raw.userId;
  const eventId = raw.event_id ?? raw.eventId;

  return {
    response,
    ...(userId ? { userId } : {}),
    ...(eventId ? { eventId } : {}),
    ...(raw.note ? { note: raw.note } : {}),
  };
}
