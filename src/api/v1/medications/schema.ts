import { z } from "zod";

export const CreateMedicationSchema = z.object({
  user_id: z.string().optional(),
  userId: z.string().optional(),
  name: z.string({ required_error: "Medication name is required" }).min(1, "Name cannot be empty"),
  dosage: z.string({ required_error: "Dosage is required" }).min(1, "Dosage cannot be empty"),
  times: z.array(z.string()).min(1, "At least one scheduled time (e.g. '08:00') is required"),
  timezone: z.string().optional().default("Asia/Kolkata"),
  active: z.boolean().optional().default(true),
  critical: z.boolean().optional().default(false),
});

export type CreateMedicationInput = z.infer<typeof CreateMedicationSchema>;

export const PatchMedicationSchema = z.object({
  name: z.string().min(1).optional(),
  dosage: z.string().min(1).optional(),
  times: z.array(z.string()).min(1).optional(),
  timezone: z.string().optional(),
  active: z.boolean().optional(),
  critical: z.boolean().optional(),
});

export type PatchMedicationInput = z.infer<typeof PatchMedicationSchema>;

export const LogMedicationDoseSchema = z.object({
  user_id: z.string().optional(),
  userId: z.string().optional(),
  scheduled_for: z.string().optional(),
  scheduledFor: z.string().optional(),
  status: z.enum(["TAKEN", "MISSED", "SKIPPED", "PENDING"]),
  responded_at: z.string().optional(),
  respondedAt: z.string().optional(),
  source: z.enum(["web", "expo", "voice"]).optional().default("web"),
  note: z.string().optional(),
});

export type LogMedicationDoseInput = z.infer<typeof LogMedicationDoseSchema>;
