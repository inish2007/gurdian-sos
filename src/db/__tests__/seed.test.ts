import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../store";
import { seedDemoData } from "../seed";

describe("Fictional Demo Seed Script (CONTEXT.md Section 6)", () => {
  beforeEach(() => {
    db.reset();
  });

  it("seeds default patient Grandma with user_id usr_12345 and location label Home", () => {
    seedDemoData(db);

    const patient = db.getUser("usr_12345");
    assert.ok(patient, "Patient usr_12345 must exist");
    assert.equal(patient.name, "Grandma");
    assert.equal(patient.role, "PATIENT");
    assert.equal(patient.mode, "ELDERLY");
    assert.deepEqual(patient.caregiver_ids, ["usr_caregiver_01", "usr_caregiver_02"]);

    // Verify caregivers
    const caregiver1 = db.getUser("usr_caregiver_01");
    assert.ok(caregiver1);
    assert.equal(caregiver1.role, "CAREGIVER");
  });

  it("seeds example emergency event with HR 124, SpO2 89, FALL, risk 95, and NO_RESPONSE outcome", () => {
    seedDemoData(db);

    const event = db.getEvent("evt_demo_emergency_01");
    assert.ok(event, "Emergency event must exist");
    assert.equal(event.user_id, "usr_12345");
    assert.equal(event.heart_rate, 124);
    assert.equal(event.spo2, 89);
    assert.equal(event.activity, "FALL");
    assert.equal(event.location_label, "Home");
    assert.equal(event.location_lat, 12.9716);
    assert.equal(event.location_lng, 77.5946);

    // Verify risk assessment snapshot
    const risk = db.getRiskAssessmentByEventId(event.id);
    assert.ok(risk, "Risk assessment snapshot must exist");
    assert.equal(risk.risk_score, 95);
    assert.equal(risk.status, "EMERGENCY");
    assert.ok(risk.reasons.length >= 3);

    // Verify intervention
    const intervention = Array.from(db.interventions.values()).find((i) => i.event_id === event.id);
    assert.ok(intervention);
    assert.equal(intervention.response_value, "NO_RESPONSE");
    assert.equal(intervention.status, "NO_RESPONSE");

    // Verify active alert
    const alert = db.getAlertByEventId(event.id);
    assert.ok(alert);
    assert.equal(alert.status, "ESCALATING");
    assert.equal(alert.urgency, "HIGH");

    // Verify audit timeline
    const timeline = db.getTimelineByAlert(alert.id);
    assert.equal(timeline.length, 5);
  });

  it("is completely idempotent when executed repeatedly", () => {
    // Run seed 5 times sequentially
    const summary1 = seedDemoData(db);
    const summary2 = seedDemoData(db);
    const summary3 = seedDemoData(db);

    assert.deepEqual(summary1, summary2, "Seed count must match exactly across repeated runs");
    assert.deepEqual(summary2, summary3, "Seed count must match exactly across repeated runs");

    // Total counts remain constant (no duplication)
    assert.equal(db.events.size, 1);
    assert.equal(db.alerts.size, 1);
    assert.equal(db.riskAssessments.size, 1);
    assert.equal(db.interventions.size, 1);
  });
});
