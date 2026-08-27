/**
 * AI Guardian - Fictional Demo Seed Data Script (CONTEXT.md Section 6)
 *
 * ⚠️ STRICT SAFETY GUARDRAIL:
 * All records below are 100% fictional test data created solely for hackathon demonstration.
 * NO REAL PATIENT OR CAREGIVER DATA IS EVER PROCESSED OR STORED.
 *
 * This script is completely idempotent: safe to run repeatedly across environments.
 */

import { db, type MemoryDatabase } from "./store";

export interface SeedSummary {
  usersCount: number;
  eventsCount: number;
  riskAssessmentsCount: number;
  interventionsCount: number;
  alertsCount: number;
  deliveryAttemptsCount: number;
  timelineEntriesCount: number;
  medicationsCount: number;
  medicationDosesCount: number;
}

/**
 * Seeds the database with fictional demo records per CONTEXT.md section 6.
 * Completely idempotent: running repeatedly produces the exact same deterministic state.
 */
export function seedDemoData(targetDb: MemoryDatabase = db): SeedSummary {
  const seedTimestamp = "2026-08-27T10:00:00.000Z";
  const escalatedTimestamp = "2026-08-27T10:00:20.000Z";

  // --------------------------------------------------------------------------
  // 1. Fictional Demo Users
  // --------------------------------------------------------------------------

  // Patient: Grandma
  const patientId = "usr_12345";
  targetDb.users.set(patientId, {
    id: patientId,
    name: "Grandma",
    role: "PATIENT",
    mode: "ELDERLY",
    language: "en",
    phone: "+15551234567",
    caregiver_ids: ["usr_caregiver_01", "usr_caregiver_02"],
    responder_ids: ["usr_asha_01"],
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  // Also maintain alias usr_grandma_demo pointing to Grandma for convenience
  targetDb.users.set("usr_grandma_demo", {
    id: "usr_grandma_demo",
    name: "Grandma",
    role: "PATIENT",
    mode: "ELDERLY",
    language: "en",
    phone: "+15551234567",
    caregiver_ids: ["usr_caregiver_01", "usr_caregiver_02"],
    responder_ids: ["usr_asha_01"],
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  // Caregivers & Responders
  targetDb.users.set("usr_caregiver_01", {
    id: "usr_caregiver_01",
    name: "Alice Caregiver (Daughter)",
    role: "CAREGIVER",
    mode: "GENERAL",
    language: "en",
    phone: "+15559876543",
    caregiver_ids: [],
    responder_ids: [],
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  targetDb.users.set("usr_caregiver_02", {
    id: "usr_caregiver_02",
    name: "Bob Caregiver (Son)",
    role: "CAREGIVER",
    mode: "GENERAL",
    language: "en",
    phone: "+15559876544",
    caregiver_ids: [],
    responder_ids: [],
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  targetDb.users.set("usr_asha_01", {
    id: "usr_asha_01",
    name: "Nurse Maya (First Responder)",
    role: "RESPONDER",
    mode: "GENERAL",
    language: "en",
    phone: "+15559876545",
    caregiver_ids: [],
    responder_ids: [],
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 2. Fictional Emergency Event: Fall Detected with High Vitals
  // --------------------------------------------------------------------------
  const eventId = "evt_demo_emergency_01";
  const clientEventId = "evt_client_demo_01";

  targetDb.events.set(eventId, {
    id: eventId,
    client_event_id: clientEventId,
    user_id: patientId,
    event_type: "FALL_DETECTED",
    confidence: 0.98,
    heart_rate: 124,
    spo2: 89,
    activity: "FALL",
    location_label: "Home",
    location_lat: 12.9716,
    location_lng: 77.5946,
    location_accuracy_m: 25,
    source: "INTERNET",
    event_timestamp: seedTimestamp,
    created_at: seedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 3. Stored Risk Snapshot (Score: 95, Status: EMERGENCY)
  // --------------------------------------------------------------------------
  const riskId = "rsk_demo_emergency_01";
  targetDb.riskAssessments.set(riskId, {
    id: riskId,
    event_id: eventId,
    user_id: patientId,
    risk_score: 95,
    status: "EMERGENCY",
    reasons: [
      "Fall detected with rapid velocity impact",
      "Heart rate elevated to 124 bpm (> 120 bpm threshold)",
      "SpO2 depressed at 89% (< 90% threshold)",
    ],
    intervention_required: true,
    evaluated_at: seedTimestamp,
    created_at: seedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 4. Intervention (20s Prompt Timeout -> NO_RESPONSE)
  // --------------------------------------------------------------------------
  const interventionId = "int_demo_emergency_01";
  targetDb.interventions.set(interventionId, {
    id: interventionId,
    event_id: eventId,
    user_id: patientId,
    status: "NO_RESPONSE",
    prompt_message: "Grandma, we detected a fall. Are you okay?",
    timer_seconds: 20,
    response_value: "NO_RESPONSE",
    responded_at: escalatedTimestamp,
    expires_at: escalatedTimestamp,
    created_at: seedTimestamp,
    updated_at: escalatedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 5. Active Emergency Alert (State: ESCALATING)
  // --------------------------------------------------------------------------
  const alertId = "alt_demo_emergency_01";
  targetDb.alerts.set(alertId, {
    id: alertId,
    event_id: eventId,
    user_id: patientId,
    risk_assessment_id: riskId,
    intervention_id: interventionId,
    status: "ESCALATING",
    urgency: "HIGH",
    escalation_level: 1,
    assigned_responders: ["usr_caregiver_01", "usr_caregiver_02"],
    created_at: seedTimestamp,
    escalated_at: escalatedTimestamp,
    updated_at: escalatedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 6. Delivery Attempts Telemetry
  // --------------------------------------------------------------------------
  targetDb.deliveryAttempts.set("del_demo_gw_01", {
    id: "del_demo_gw_01",
    alert_id: alertId,
    event_id: eventId,
    transport: "GATEWAY",
    packet_id: "pkt_demo_mesh_01",
    relay_id: "relay_phone_01",
    gateway_id: "gw_station_home",
    status: "DELIVERED",
    attempted_at: seedTimestamp,
    created_at: seedTimestamp,
  });

  targetDb.deliveryAttempts.set("del_demo_sms_01", {
    id: "del_demo_sms_01",
    alert_id: alertId,
    event_id: eventId,
    transport: "SMS",
    status: "FORWARDED",
    error_message: "Simulated voice call dispatch (Hackathon Demo)",
    attempted_at: escalatedTimestamp,
    created_at: escalatedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 7. Audit Timeline Entries
  // --------------------------------------------------------------------------
  // Clean up any previously existing timeline entries for this demo alert
  for (const [k, t] of targetDb.timelineEntries.entries()) {
    if (t.alert_id === alertId || t.event_id === eventId) {
      targetDb.timelineEntries.delete(k);
    }
  }

  targetDb.timelineEntries.set("tml_demo_01", {
    id: "tml_demo_01",
    alert_id: alertId,
    event_id: eventId,
    user_id: patientId,
    actor_id: null,
    stage: "EVENT_DETECTED",
    title: "Fall Event Detected",
    description: "Wearable device detected high-impact fall (Heart Rate: 124, SpO2: 89%).",
    metadata: { activity: "FALL", heartRate: 124, spo2: 89 },
    occurred_at: seedTimestamp,
    created_at: seedTimestamp,
  });

  targetDb.timelineEntries.set("tml_demo_02", {
    id: "tml_demo_02",
    alert_id: alertId,
    event_id: eventId,
    user_id: patientId,
    actor_id: null,
    stage: "RISK_EVALUATED",
    title: "Risk Evaluated: EMERGENCY (Score 95)",
    description: "Calculated risk score 95 based on fall impact and abnormal vitals.",
    metadata: { score: 95, status: "EMERGENCY" },
    occurred_at: seedTimestamp,
    created_at: seedTimestamp,
  });

  targetDb.timelineEntries.set("tml_demo_03", {
    id: "tml_demo_03",
    alert_id: alertId,
    event_id: eventId,
    user_id: patientId,
    actor_id: null,
    stage: "INTERVENTION_STARTED",
    title: "Intervention Prompt Initiated",
    description: "20-second audio prompt 'Are you okay Grandma?' played on patient device.",
    metadata: { timerSeconds: 20 },
    occurred_at: seedTimestamp,
    created_at: seedTimestamp,
  });

  targetDb.timelineEntries.set("tml_demo_04", {
    id: "tml_demo_04",
    alert_id: alertId,
    event_id: eventId,
    user_id: patientId,
    actor_id: null,
    stage: "INTERVENTION_RESPONDED",
    title: "Intervention Timeout: NO_RESPONSE",
    description: "No response received within 20 seconds. Initiating caregiver escalation.",
    metadata: { response: "NO_RESPONSE" },
    occurred_at: escalatedTimestamp,
    created_at: escalatedTimestamp,
  });

  targetDb.timelineEntries.set("tml_demo_05", {
    id: "tml_demo_05",
    alert_id: alertId,
    event_id: eventId,
    user_id: patientId,
    actor_id: null,
    stage: "ALERT_CREATED",
    title: "Emergency Alert Escalating",
    description: "Emergency alert dispatched to primary caregivers (Alice & Bob).",
    metadata: { alertStatus: "ESCALATING", escalationLevel: 1 },
    occurred_at: escalatedTimestamp,
    created_at: escalatedTimestamp,
  });

  // --------------------------------------------------------------------------
  // 8. Fictional Medication Schedules & Dose Logs (CONTEXT.md §3 & §4B)
  // --------------------------------------------------------------------------
  const med1Id = "med_demo_metformin";
  targetDb.medications.set(med1Id, {
    id: med1Id,
    user_id: patientId,
    name: "Metformin 500mg",
    dosage: "500mg — 2x daily (morning & evening)",
    times: ["08:00", "20:00"],
    timezone: "Asia/Kolkata",
    active: true,
    critical: true,
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  const med2Id = "med_demo_amlodipine";
  targetDb.medications.set(med2Id, {
    id: med2Id,
    user_id: patientId,
    name: "Amlodipine 5mg",
    dosage: "5mg — daily morning",
    times: ["09:00"],
    timezone: "Asia/Kolkata",
    active: true,
    critical: false,
    created_at: seedTimestamp,
    updated_at: seedTimestamp,
  });

  // Seed sample dose event logs
  targetDb.medicationDoses.set("dos_demo_01", {
    id: "dos_demo_01",
    schedule_id: med1Id,
    user_id: patientId,
    scheduled_for: "2026-08-27T08:00:00.000Z",
    status: "TAKEN",
    responded_at: "2026-08-27T08:04:12.000Z",
    source: "web",
    created_at: "2026-08-27T08:04:12.000Z",
  });

  targetDb.medicationDoses.set("dos_demo_02", {
    id: "dos_demo_02",
    schedule_id: med2Id,
    user_id: patientId,
    scheduled_for: "2026-08-27T09:00:00.000Z",
    status: "TAKEN",
    responded_at: "2026-08-27T09:01:45.000Z",
    source: "web",
    created_at: "2026-08-27T09:01:45.000Z",
  });

  return {
    usersCount: targetDb.users.size,
    eventsCount: targetDb.events.size,
    riskAssessmentsCount: targetDb.riskAssessments.size,
    interventionsCount: targetDb.interventions.size,
    alertsCount: targetDb.alerts.size,
    deliveryAttemptsCount: targetDb.deliveryAttempts.size,
    timelineEntriesCount: targetDb.timelineEntries.size,
    medicationsCount: targetDb.medications.size,
    medicationDosesCount: targetDb.medicationDoses.size,
  };
}

// If executed directly from CLI (e.g. `npx tsx src/db/seed.ts`)
if (typeof process !== "undefined" && process.argv[1]?.endsWith("seed.ts")) {
  const summary = seedDemoData(db);
  console.log("\n=======================================================");
  console.log("  AI GUARDIAN - FICTIONAL DEMO SEED COMPLETED");
  console.log("  (Strict safety: 100% fictional test data only)");
  console.log("=======================================================");
  console.log(`  Users Seeded:             ${summary.usersCount}`);
  console.log(`  Events Seeded:            ${summary.eventsCount}`);
  console.log(`  Risk Assessments Seeded:  ${summary.riskAssessmentsCount}`);
  console.log(`  Interventions Seeded:     ${summary.interventionsCount}`);
  console.log(`  Alerts Seeded:            ${summary.alertsCount}`);
  console.log(`  Delivery Telemetry:       ${summary.deliveryAttemptsCount}`);
  console.log(`  Audit Timeline Entries:   ${summary.timelineEntriesCount}`);
  console.log(`  Medication Schedules:     ${summary.medicationsCount}`);
  console.log(`  Medication Dose Records:  ${summary.medicationDosesCount}`);
  console.log("=======================================================\n");
}
