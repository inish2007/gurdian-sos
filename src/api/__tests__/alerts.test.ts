import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { db } from "@/db";

describe("Caregiver Read Model - Alerts Endpoints", () => {
  beforeEach(() => {
    db.reset();
  });

  it("GET /api/v1/alerts lists active alerts by default using status index", async () => {
    // Create an active alert 1
    const alert1 = db.createAlert({
      event_id: "evt_active_01",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // Create an active alert 2
    const alert2 = db.createAlert({
      event_id: "evt_active_02",
      user_id: "usr_grandma_demo",
      status: "PENDING_ACK",
      urgency: "CRITICAL",
      escalation_level: 2,
      assigned_responders: ["usr_caregiver_01", "usr_asha_01"],
    });

    // Create a resolved alert 3
    const alert3 = db.createAlert({
      event_id: "evt_resolved_03",
      user_id: "usr_grandma_demo",
      status: "RESOLVED",
      urgency: "LOW",
      escalation_level: 1,
      assigned_responders: [],
      resolved_at: new Date().toISOString(),
    });

    // 1. Default request (active alerts only)
    const reqDefault = new Request("http://localhost/api/v1/alerts", { method: "GET" });
    const resDefault = await handleV1ApiRequest(reqDefault);
    assert.equal(resDefault.status, 200);

    const bodyDefault = await resDefault.json();
    assert.equal(bodyDefault.ok, true);
    assert.equal(bodyDefault.data.total, 2);
    const ids = bodyDefault.data.alerts.map((a: { alert_id: string }) => a.alert_id);
    assert.ok(ids.includes(alert1.id));
    assert.ok(ids.includes(alert2.id));
    assert.ok(!ids.includes(alert3.id));

    // 2. Query all alerts
    const reqAll = new Request("http://localhost/api/v1/alerts?status=all", { method: "GET" });
    const resAll = await handleV1ApiRequest(reqAll);
    const bodyAll = await resAll.json();
    assert.equal(bodyAll.data.total, 3);

    // 3. Query only resolved alerts
    const reqResolved = new Request("http://localhost/api/v1/alerts?status=RESOLVED", { method: "GET" });
    const resResolved = await handleV1ApiRequest(reqResolved);
    const bodyResolved = await resResolved.json();
    assert.equal(bodyResolved.data.total, 1);
    assert.equal(bodyResolved.data.alerts[0].alert_id, alert3.id);
  });

  it("GET /api/v1/alerts/:alert_id returns the complete Caregiver Read Model joined server-side", async () => {
    const now = new Date().toISOString();

    // 1. Create User
    const user = db.createUser({
      id: "usr_patient_test",
      name: "Grandma Evelyn",
      role: "PATIENT",
      mode: "ELDERLY",
      language: "en",
      phone: "+15559876543",
      caregiver_ids: ["usr_cg_alice", "usr_cg_bob"],
      responder_ids: ["usr_asha_charlie"],
    });

    // 2. Create Event
    const event = db.createEvent({
      id: "evt_detail_test_01",
      user_id: user.id,
      event_type: "FALL_DETECTED",
      confidence: 0.94,
      heart_rate: 128,
      spo2: 88,
      activity: "FALL",
      location_label: "Living Room",
      location_lat: 12.9716,
      location_lng: 77.5946,
      location_accuracy_m: 25,
      voice_response: "NO_RESPONSE",
      source: "BLE_MESH",
      event_timestamp: now,
    });

    // 3. Create Risk Assessment
    const risk = db.createRiskAssessment({
      event_id: event.id,
      user_id: user.id,
      risk_score: 95,
      status: "EMERGENCY",
      reasons: ["fall detected", "elevated heart rate", "low SpO2"],
      intervention_required: true,
      evaluated_at: now,
    });

    // 4. Create Intervention
    const intervention = db.createIntervention({
      event_id: event.id,
      user_id: user.id,
      status: "NO_RESPONSE",
      prompt_message: "Are you okay?",
      timer_seconds: 20,
      response_value: "NO_RESPONSE",
      responded_at: now,
      expires_at: new Date(Date.now() + 20000).toISOString(),
    });

    // 5. Create Alert
    const alert = db.createAlert({
      event_id: event.id,
      user_id: user.id,
      risk_assessment_id: risk.id,
      intervention_id: intervention.id,
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_cg_alice", "usr_cg_bob"],
      escalated_at: now,
    });

    // 6. Record Delivery Attempt
    db.createDeliveryAttempt({
      alert_id: alert.id,
      event_id: event.id,
      transport: "BLE_MESH",
      packet_id: "pkt_mesh_01",
      relay_id: "relay_phone_1",
      gateway_id: "gw_living_room",
      status: "FORWARDED",
      attempted_at: now,
    });

    // 7. Record Acknowledgment
    db.createAcknowledgment({
      alert_id: alert.id,
      responder_id: "usr_cg_alice",
      responder_name: "Alice Caregiver",
      note: "Alert received, calling now.",
      acknowledged_at: now,
    });

    // 8. Record Caregiver Action
    db.createAction({
      alert_id: alert.id,
      actor_id: "usr_cg_alice",
      action_type: "CALL_PATIENT",
      is_simulated: true,
      result: "SIMULATED_CALL_CONNECTED",
      performed_at: now,
    });

    // 9. Record Timeline Entries
    db.createTimelineEntry({
      alert_id: alert.id,
      event_id: event.id,
      user_id: user.id,
      stage: "EVENT_DETECTED",
      title: "Fall Event Detected",
      description: "Sensor reported fall with 94% confidence.",
      metadata: { eventId: event.id },
      occurred_at: now,
    });

    db.createTimelineEntry({
      alert_id: alert.id,
      event_id: event.id,
      user_id: user.id,
      stage: "ALERT_CREATED",
      title: "Alert Escalated",
      description: "Escalating emergency alert to caregivers.",
      metadata: { alertId: alert.id },
      occurred_at: now,
    });

    // Execute Request
    const req = new Request(`http://localhost/api/v1/alerts/${alert.id}`, { method: "GET" });
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);

    const data = body.data;

    // Check all joined sections
    assert.equal(data.alert_id, alert.id);

    // Patient
    assert.equal(data.patient.id, user.id);
    assert.equal(data.patient.name, "Grandma Evelyn");
    assert.deepEqual(data.patient.caregivers, ["usr_cg_alice", "usr_cg_bob"]);

    // Event
    assert.equal(data.event.id, event.id);
    assert.equal(data.event.type, "FALL_DETECTED");
    assert.equal(data.event.source, "BLE_MESH");

    // Vitals
    assert.equal(data.vitals.heart_rate, 128);
    assert.equal(data.vitals.spo2, 88);
    assert.equal(data.vitals.activity, "FALL");

    // Location
    assert.equal(data.location.label, "Living Room");
    assert.equal(data.location.lat, 12.9716);
    assert.equal(data.location.lng, 77.5946);
    assert.equal(data.location.is_available, true);

    // Risk
    assert.equal(data.risk.score, 95);
    assert.equal(data.risk.status, "EMERGENCY");
    assert.deepEqual(data.risk.reasons, ["fall detected", "elevated heart rate", "low SpO2"]);

    // Intervention
    assert.equal(data.intervention.status, "NO_RESPONSE");
    assert.equal(data.intervention.response, "NO_RESPONSE");

    // Alert
    assert.equal(data.alert.status, "ESCALATING");
    assert.equal(data.alert.escalation_level, 1);

    // Delivery
    assert.equal(data.delivery.attempts.length, 1);
    assert.equal(data.delivery.latest_transport, "BLE_MESH");

    // Acknowledgments & Actions
    assert.equal(data.acknowledgments.length, 1);
    assert.equal(data.acknowledgments[0].responder_name, "Alice Caregiver");
    assert.equal(data.actions.length, 1);
    assert.equal(data.actions[0].action_type, "CALL_PATIENT");

    // Resolution
    assert.equal(data.resolution.is_resolved, false);

    // Timeline
    assert.equal(data.timeline.length, 2);
    assert.equal(data.timeline[0].stage, "EVENT_DETECTED");
    assert.equal(data.timeline[1].stage, "ALERT_CREATED");
  });

  it("GET /api/v1/alerts/:alert_id returns 404 for non-existent alert ID", async () => {
    const req = new Request("http://localhost/api/v1/alerts/alt_non_existent_999", { method: "GET" });
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 404);

    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "NOT_FOUND");
  });
});
