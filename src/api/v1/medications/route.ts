import { db } from "@/db";
import { jsonSuccess, notFound, badRequest } from "@/api/common/response";
import type { RouteHandler } from "@/api/common/types";
import {
  CreateMedicationSchema,
  PatchMedicationSchema,
  LogMedicationDoseSchema,
} from "./schema";

/**
 * GET /api/v1/medications
 * List medication schedules and recent dose events for a patient.
 */
export const handleGetMedications: RouteHandler = async (request, context) => {
  const userId =
    context.searchParams.get("user_id") ||
    context.searchParams.get("userId") ||
    "usr_12345";

  const schedules = db.listMedicationsByUser(userId);
  const recentDoses = db.listMedicationDosesByUser(userId, 50);

  return jsonSuccess({
    user_id: userId,
    schedules,
    recent_doses: recentDoses,
  });
};

/**
 * POST /api/v1/medications
 * Create a new medication schedule.
 */
export const handlePostMedication: RouteHandler = async (request, context) => {
  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return badRequest("Invalid JSON body");
  }

  const parsed = CreateMedicationSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return badRequest("Validation failed", parsed.error.format());
  }

  const data = parsed.data;
  const userId = data.user_id || data.userId || "usr_12345";

  const schedule = db.createMedication({
    user_id: userId,
    name: data.name,
    dosage: data.dosage,
    times: data.times,
    timezone: data.timezone || "Asia/Kolkata",
    active: data.active !== undefined ? data.active : true,
    critical: data.critical !== undefined ? data.critical : false,
  });

  return jsonSuccess({ schedule }, 201);
};

/**
 * PATCH /api/v1/medications/:id
 * Update an existing medication schedule (edit details or toggle active status).
 */
export const handlePatchMedication: RouteHandler = async (request, context) => {
  const medId = context.params["id"];
  if (!medId) {
    return badRequest("Medication ID is required");
  }

  const existing = db.getMedication(medId);
  if (!existing) {
    return notFound(`Medication schedule not found: ${medId}`);
  }

  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return badRequest("Invalid JSON body");
  }

  const parsed = PatchMedicationSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return badRequest("Validation failed", parsed.error.format());
  }

  const data = parsed.data;
  const updated = db.updateMedication(medId, {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.dosage !== undefined ? { dosage: data.dosage } : {}),
    ...(data.times !== undefined ? { times: data.times } : {}),
    ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
    ...(data.active !== undefined ? { active: data.active } : {}),
    ...(data.critical !== undefined ? { critical: data.critical } : {}),
  });

  return jsonSuccess({ schedule: updated });
};

/**
 * POST /api/v1/medications/:id/dose
 * Log a medication dose response (TAKEN, MISSED, SKIPPED, PENDING).
 * Per CONTEXT.md §3 & §6.3:
 * Missed doses create a timeline audit entry only — they do NOT create or escalate emergency alerts.
 */
export const handlePostMedicationDose: RouteHandler = async (request, context) => {
  const medId = context.params["id"];
  if (!medId) {
    return badRequest("Medication ID is required");
  }

  const schedule = db.getMedication(medId);
  if (!schedule) {
    return notFound(`Medication schedule not found: ${medId}`);
  }

  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return badRequest("Invalid JSON body");
  }

  const parsed = LogMedicationDoseSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return badRequest("Validation failed", parsed.error.format());
  }

  const data = parsed.data;
  const now = new Date().toISOString();
  const userId = data.user_id || data.userId || schedule.user_id;
  const scheduledFor = data.scheduled_for || data.scheduledFor || now;
  const respondedAt = data.responded_at || data.respondedAt || now;

  const dose = db.createMedicationDose({
    schedule_id: schedule.id,
    user_id: userId,
    scheduled_for: scheduledFor,
    status: data.status,
    responded_at: data.status !== "PENDING" ? respondedAt : null,
    source: data.source || "web",
  });

  let timelineEntry = undefined;

  // If dose was MISSED or SKIPPED, create a timeline audit record
  // (strictly WITHOUT creating or escalating an alert)
  if (data.status === "MISSED" || data.status === "SKIPPED") {
    timelineEntry = db.createTimelineEntry({
      user_id: userId,
      stage: "MEDICATION_LOGGED",
      title:
        data.status === "MISSED"
          ? `Missed Medication: ${schedule.name}`
          : `Skipped Medication: ${schedule.name}`,
      description: `Patient ${data.status.toLowerCase()} dose of ${schedule.name} (${schedule.dosage}) scheduled for ${scheduledFor}. Source: ${data.source}.`,
      metadata: {
        schedule_id: schedule.id,
        dose_id: dose.id,
        medication_name: schedule.name,
        dosage: schedule.dosage,
        status: data.status,
        scheduled_for: scheduledFor,
        source: data.source,
        critical: schedule.critical,
      },
      occurred_at: respondedAt,
    });
  }

  return jsonSuccess(
    {
      dose,
      schedule,
      ...(timelineEntry ? { timeline_entry: timelineEntry } : {}),
    },
    201
  );
};
