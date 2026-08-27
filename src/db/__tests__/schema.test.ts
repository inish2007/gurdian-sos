import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { generatePrefixedId, isValidPrefixedId } from "../id";
import { db } from "../store";
import {
  mapPatientEventInputToRecord,
  mapRecordToPatientEventInput,
  mapRiskAssessmentToRecord,
  mapRecordToRiskAssessment,
  type PatientEventInput,
  type RiskAssessment,
} from "../../lib/integration/trackA";

describe("Backend Persistence & Schema Verification", () => {
  beforeEach(() => {
    db.reset();
  });

  it("generates stable, valid prefixed IDs", () => {
    const userId = generatePrefixedId("usr");
    const eventId = generatePrefixedId("evt");
    const alertId = generatePrefixedId("alt");
    const riskId = generatePrefixedId("rsk");

    assert.equal(isValidPrefixedId(userId, "usr"), true);
    assert.equal(isValidPrefixedId(eventId, "evt"), true);
    assert.equal(isValidPrefixedId(alertId, "alt"), true);
    assert.equal(isValidPrefixedId(riskId, "rsk"), true);
    assert.equal(isValidPrefixedId(userId, "evt"), false);
  });

  it("stores and retrieves events with idempotency on client_event_id", () => {
    const clientEventId = "client_idemp_12345";
    const now = new Date().toISOString();

    const event1 = db.createEvent({
      client_event_id: clientEventId,
      user_id: "usr_grandma_demo",
      event_type: "FALL_DETECTED",
      confidence: 0.95,
      heart_rate: 128,
      spo2: 88,
      activity: "FALL",
      location_label: "Living Room",
      source: "INTERNET",
      event_timestamp: now,
    });

    assert.ok(event1.id.startsWith("evt_"));
    assert.equal(event1.client_event_id, clientEventId);

    // Duplicate submission with same client_event_id
    const event2 = db.createEvent({
      client_event_id: clientEventId,
      user_id: "usr_grandma_demo",
      event_type: "FALL_DETECTED",
      confidence: 0.95,
      heart_rate: 128,
      spo2: 88,
      activity: "FALL",
      location_label: "Living Room",
      source: "INTERNET",
      event_timestamp: now,
    });

    // Must return the exact same event without creating a new one
    assert.equal(event1.id, event2.id);
    assert.equal(db.events.size, 1);
  });

  it("enforces alert state machine and active alerts indexing", () => {
    const eventId = generatePrefixedId("evt");

    // Create Alert in CREATED state
    const alert1 = db.createAlert({
      event_id: eventId,
      user_id: "usr_grandma_demo",
      status: "CREATED",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    assert.equal(alert1.status, "CREATED");

    // Transition to ESCALATING
    const alertEscalating = db.updateAlert(alert1.id, {
      status: "ESCALATING",
      escalated_at: new Date().toISOString(),
    });
    assert.equal(alertEscalating?.status, "ESCALATING");

    // Active alerts should include alert1
    let activeAlerts = db.listActiveAlerts();
    assert.equal(activeAlerts.length, 1);
    assert.equal(activeAlerts[0]?.id, alert1.id);

    // Create another alert and resolve alert1
    const alert2 = db.createAlert({
      event_id: generatePrefixedId("evt"),
      user_id: "usr_grandma_demo",
      status: "PENDING_ACK",
      urgency: "HIGH",
      escalation_level: 2,
      assigned_responders: ["usr_caregiver_01", "usr_asha_01"],
    });

    db.updateAlert(alert1.id, {
      status: "RESOLVED",
      resolved_at: new Date().toISOString(),
    });

    // Active alerts must exclude resolved alert1 and include alert2
    activeAlerts = db.listActiveAlerts();
    assert.equal(activeAlerts.length, 1);
    assert.equal(activeAlerts[0]?.id, alert2.id);
  });

  it("records acknowledgments, caregiver actions, and timeline entries", () => {
    const alert = db.createAlert({
      event_id: generatePrefixedId("evt"),
      user_id: "usr_grandma_demo",
      status: "PENDING_ACK",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // Record Action
    const action = db.createAction({
      alert_id: alert.id,
      actor_id: "usr_caregiver_01",
      action_type: "CALL_PATIENT",
      is_simulated: true,
      result: "CONNECTED_SIMULATED",
      performed_at: new Date().toISOString(),
    });
    assert.ok(action.id.startsWith("act_"));
    const actions = db.getActionsByAlert(alert.id);
    assert.equal(actions.length, 1);

    // Record Acknowledgment
    const ack = db.createAcknowledgment({
      alert_id: alert.id,
      responder_id: "usr_caregiver_01",
      responder_name: "Caregiver Alice",
      note: "Spoke with patient, on the way",
      acknowledged_at: new Date().toISOString(),
    });
    assert.ok(ack.id.startsWith("ack_"));

    // Record Timeline Entry
    const timeline = db.createTimelineEntry({
      alert_id: alert.id,
      event_id: alert.event_id,
      user_id: alert.user_id,
      actor_id: "usr_caregiver_01",
      stage: "ACKNOWLEDGED",
      title: "Alert Acknowledged",
      description: "Caregiver Alice acknowledged the alert.",
      metadata: { responderId: "usr_caregiver_01" },
      occurred_at: new Date().toISOString(),
    });
    assert.ok(timeline.id.startsWith("tml_"));

    const timelineList = db.getTimelineByAlert(alert.id);
    assert.equal(timelineList.length, 1);
    assert.equal(timelineList[0]?.stage, "ACKNOWLEDGED");
  });

  it("correctly adapts shared Track A contracts to storage records", () => {
    const input: PatientEventInput = {
      client_event_id: "dev_evt_99",
      type: "FALL_DETECTED",
      confidence: 0.88,
      heart_rate: 124,
      spo2: 89,
      activity: "FALL",
      location_label: "Home",
      location: { lat: 12.9716, lng: 77.5946, accuracy_m: 40 },
      voice_response: "NO_RESPONSE",
    };

    const eventRecord = mapPatientEventInputToRecord(input, "usr_grandma_demo");
    assert.equal(eventRecord.client_event_id, "dev_evt_99");
    assert.equal(eventRecord.event_type, "FALL_DETECTED");
    assert.equal(eventRecord.location_lat, 12.9716);

    const backToInput = mapRecordToPatientEventInput(eventRecord);
    assert.equal(backToInput.type, "FALL_DETECTED");
    assert.equal(backToInput.location?.lng, 77.5946);

    const riskInput: RiskAssessment = {
      score: 95,
      status: "EMERGENCY",
      reasons: ["fall detected", "high heart rate"],
    };

    const riskRecord = mapRiskAssessmentToRecord(riskInput, eventRecord.id, eventRecord.user_id);
    assert.equal(riskRecord.risk_score, 95);
    assert.equal(riskRecord.status, "EMERGENCY");
    assert.equal(riskRecord.intervention_required, true);

    const backToRisk = mapRecordToRiskAssessment(riskRecord);
    assert.equal(backToRisk.score, 95);
    assert.equal(backToRisk.status, "EMERGENCY");
  });
});
