import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { db } from "@/db";

describe("E2E Demo Acceptance Path - Online Lifecycle (CONTEXT.md Section 8)", () => {
  beforeEach(() => {
    db.reset();
  });

  it("completes the full online emergency lifecycle from event ingestion to resolution", async () => {
    // 1. Ingest event via POST /api/v1/events
    const eventPayload = {
      client_event_id: "evt_client_e2e_001",
      user_id: "usr_grandma_demo",
      type: "FALL_DETECTED",
      confidence: 0.95,
      timestamp: "2026-08-27T10:00:00Z",
      heart_rate: 128,
      spo2: 88,
      location: {
        label: "Home Bedroom",
        lat: 12.9716,
        lng: 77.5946,
        accuracy_m: 20,
      },
      risk: {
        score: 95,
        status: "EMERGENCY",
        reasons: ["Critical fall detected", "Heart rate elevated above 120 bpm", "SpO2 below 90%"],
      },
      source: "INTERNET",
    };

    const reqEvent = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "idm_key_e2e_event_001",
      },
      body: JSON.stringify(eventPayload),
    });

    const resEvent = await handleV1ApiRequest(reqEvent);
    assert.equal(resEvent.status, 201);
    const bodyEvent = await resEvent.json();
    assert.equal(bodyEvent.ok, true);
    const eventId = bodyEvent.data.event_id;
    assert.ok(eventId);

    // Verify stored event & risk assessment
    assert.equal(db.events.size, 1);
    assert.equal(db.getRiskAssessmentByEventId(eventId)?.risk_score, 95);

    // 2. Patient prompt expires -> NO_RESPONSE recorded on intervention
    // Setup intervention linked to this event
    const intervention = db.createIntervention({
      event_id: eventId,
      user_id: "usr_grandma_demo",
      status: "PENDING",
      prompt_message: "Are you okay Grandma?",
      timer_seconds: 20,
      expires_at: "2026-08-27T10:00:20Z",
    });

    const reqResponse = new Request(`http://localhost/api/v1/interventions/${intervention.id}/response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        response: "NO_RESPONSE",
      }),
    });

    const resResponse = await handleV1ApiRequest(reqResponse);
    assert.equal(resResponse.status, 200);
    const bodyResponse = await resResponse.json();
    assert.equal(bodyResponse.ok, true);
    assert.equal(bodyResponse.data.escalated, true);
    assert.equal(bodyResponse.data.alert_status, "ESCALATING");
    const alertId = bodyResponse.data.alert_id;
    assert.ok(alertId);

    // 3. Caregiver API lists active emergency alerts (GET /api/v1/alerts)
    const reqList = new Request("http://localhost/api/v1/alerts", { method: "GET" });
    const resList = await handleV1ApiRequest(reqList);
    assert.equal(resList.status, 200);
    const bodyList = await resList.json();
    assert.equal(bodyList.ok, true);
    assert.equal(bodyList.data.total, 1);
    assert.equal(bodyList.data.alerts[0].alert_id, alertId);
    assert.equal(bodyList.data.alerts[0].status, "ESCALATING");
    assert.equal(bodyList.data.alerts[0].vitals.heart_rate, 128);

    // 4. Caregiver loads full detail read model (GET /api/v1/alerts/:alert_id)
    const reqDetail = new Request(`http://localhost/api/v1/alerts/${alertId}`, { method: "GET" });
    const resDetail = await handleV1ApiRequest(reqDetail);
    assert.equal(resDetail.status, 200);
    const bodyDetail = await resDetail.json();
    assert.equal(bodyDetail.ok, true);

    const readModel = bodyDetail.data;
    assert.equal(readModel.patient.name, "Grandma");
    assert.equal(readModel.event.type, "FALL_DETECTED");
    assert.equal(readModel.vitals.heart_rate, 128);
    assert.equal(readModel.vitals.spo2, 88);
    assert.equal(readModel.location.lat, 12.9716);
    assert.equal(readModel.risk.score, 95);
    assert.equal(readModel.intervention.response, "NO_RESPONSE");
    assert.equal(readModel.alert.status, "ESCALATING");
    assert.ok(readModel.timeline.length >= 2);

    // 5. Caregiver performs simulated phone call action (POST /api/v1/alerts/:alert_id/call)
    const reqCall = new Request(`http://localhost/api/v1/alerts/${alertId}/call`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor_id: "usr_caregiver_01" }),
    });
    const resCall = await handleV1ApiRequest(reqCall);
    assert.equal(resCall.status, 200);
    const bodyCall = await resCall.json();
    assert.equal(bodyCall.data.is_simulated, true);
    assert.equal(bodyCall.data.action.action_type, "CALL_PATIENT");

    // 6. Caregiver acknowledges alert (POST /api/v1/alerts/:alert_id/acknowledge)
    const reqAck = new Request(`http://localhost/api/v1/alerts/${alertId}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responder_id: "usr_caregiver_01",
        responder_name: "Alice Caregiver",
        note: "I am responding to Grandma's emergency.",
      }),
    });
    const resAck = await handleV1ApiRequest(reqAck);
    assert.equal(resAck.status, 200);
    const bodyAck = await resAck.json();
    assert.equal(bodyAck.ok, true);
    assert.equal(bodyAck.data.status, "ACKNOWLEDGED");

    // Verify detail now reflects ACKNOWLEDGED state
    const resDetailAfterAck = await handleV1ApiRequest(new Request(`http://localhost/api/v1/alerts/${alertId}`, { method: "GET" }));
    const bodyDetailAfterAck = await resDetailAfterAck.json();
    assert.equal(bodyDetailAfterAck.data.alert.status, "ACKNOWLEDGED");
    assert.equal(bodyDetailAfterAck.data.acknowledgments.length, 1);
    assert.equal(bodyDetailAfterAck.data.actions.length, 1);

    // 7. Caregiver marks emergency as resolved (POST /api/v1/alerts/:alert_id/resolve)
    const reqResolve = new Request(`http://localhost/api/v1/alerts/${alertId}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
        note: "Grandma is safe and resting.",
      }),
    });
    const resResolve = await handleV1ApiRequest(reqResolve);
    assert.equal(resResolve.status, 200);
    const bodyResolve = await resResolve.json();
    assert.equal(bodyResolve.ok, true);
    assert.equal(bodyResolve.data.status, "RESOLVED");

    // 8. Verify active alerts list is now empty, but ?status=all shows the resolved record
    const resListActive = await handleV1ApiRequest(new Request("http://localhost/api/v1/alerts", { method: "GET" }));
    const bodyListActive = await resListActive.json();
    assert.equal(bodyListActive.data.total, 0, "Resolved alerts must not show in default active list");

    const resListAll = await handleV1ApiRequest(new Request("http://localhost/api/v1/alerts?status=all", { method: "GET" }));
    const bodyListAll = await resListAll.json();
    assert.equal(bodyListAll.data.total, 1);
    assert.equal(bodyListAll.data.alerts[0].status, "RESOLVED");
  });
});

describe("E2E Demo Acceptance Path - Offline Gateway Lifecycle (CONTEXT.md Section 8)", () => {
  beforeEach(() => {
    db.reset();
  });

  it("completes the full offline gateway ingestion, deduplication, and alert lifecycle", async () => {
    const packetPayload = {
      packet_id: "pkt_mesh_e2e_777",
      client_event_id: "evt_device_e2e_777",
      sender_pseudonym: "grandma_mesh_01",
      event_type: "MANUAL_SOS",
      timestamp: new Date().toISOString(),
      ttl_seconds: 900,
      urgency: "HIGH",
      location: {
        lat: 12.9716,
        lng: 77.5946,
        accuracy_m: 15,
      },
      response_state: "HELP",
      relay_id: "relay_node_alpha",
      gateway_id: "gw_station_north",
    };

    // 1. Gateway forwards packet
    const reqGw1 = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(packetPayload),
    });

    const resGw1 = await handleV1ApiRequest(reqGw1);
    assert.equal(resGw1.status, 201);
    const bodyGw1 = await resGw1.json();
    assert.equal(bodyGw1.ok, true);
    const eventId = bodyGw1.data.event_id;
    const alertId = bodyGw1.data.alert_id;
    assert.ok(eventId);
    assert.ok(alertId);

    // 2. Gateway re-sends packet through a secondary relay (deduplication check)
    const reqGw2 = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...packetPayload,
        relay_id: "relay_node_beta_dup",
      }),
    });

    const resGw2 = await handleV1ApiRequest(reqGw2);
    assert.equal(resGw2.status, 201);
    const bodyGw2 = await resGw2.json();
    assert.equal(bodyGw2.data.event_id, eventId);
    assert.equal(bodyGw2.data.alert_id, alertId);
    assert.equal(db.events.size, 1, "Deduplication must prevent duplicate event creation");
    assert.equal(db.alerts.size, 1, "Deduplication must prevent duplicate alert creation");

    // 3. Caregiver reads joined alert model
    const resDetail = await handleV1ApiRequest(new Request(`http://localhost/api/v1/alerts/${alertId}`, { method: "GET" }));
    const bodyDetail = await resDetail.json();
    assert.equal(bodyDetail.data.event.source, "GATEWAY");
    assert.equal(bodyDetail.data.delivery.attempts.length, 2, "Both relay attempts logged");
    assert.equal(bodyDetail.data.alert.status, "ESCALATING");

    // 4. Caregiver contacts secondary caregiver
    const reqContact = new Request(`http://localhost/api/v1/alerts/${alertId}/contact-caregiver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
        recipient_id: "usr_caregiver_02",
        message: "Offline SOS received from Grandma.",
      }),
    });
    const resContact = await handleV1ApiRequest(reqContact);
    assert.equal(resContact.status, 200);

    // 5. Caregiver acknowledges & resolves
    await handleV1ApiRequest(new Request(`http://localhost/api/v1/alerts/${alertId}/acknowledge`, { method: "POST" }));
    const resResolve = await handleV1ApiRequest(new Request(`http://localhost/api/v1/alerts/${alertId}/resolve`, { method: "POST" }));
    assert.equal(resResolve.status, 200);
    const bodyResolve = await resResolve.json();
    assert.equal(bodyResolve.data.status, "RESOLVED");
  });
});

describe("Negative-Path & Guardrail Integration Coverage (CONTEXT.md Section 9 & 11)", () => {
  beforeEach(() => {
    db.reset();
  });

  it("OK intervention response does NOT escalate or create emergency alert", async () => {
    const event = db.createEvent({
      user_id: "usr_grandma_demo",
      event_type: "NORMAL",
      confidence: 0.6,
      source: "INTERNET",
      event_timestamp: new Date().toISOString(),
    });

    const intervention = db.createIntervention({
      event_id: event.id,
      user_id: "usr_grandma_demo",
      status: "PENDING",
      prompt_message: "Are you okay?",
      timer_seconds: 20,
      expires_at: new Date(Date.now() + 20000).toISOString(),
    });

    const reqOk = new Request(`http://localhost/api/v1/interventions/${intervention.id}/response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: "OK" }),
    });

    const resOk = await handleV1ApiRequest(reqOk);
    assert.equal(resOk.status, 200);
    const bodyOk = await resOk.json();
    assert.equal(bodyOk.data.escalated, false);
    assert.equal(bodyOk.data.status, "OK");
    assert.equal(db.alerts.size, 0, "No alert must be created for OK response");

    // Active alerts list remains empty
    const resList = await handleV1ApiRequest(new Request("http://localhost/api/v1/alerts", { method: "GET" }));
    const bodyList = await resList.json();
    assert.equal(bodyList.data.total, 0);
  });

  it("rejects invalid event payload with 400 INVALID_EVENT and descriptive details", async () => {
    const reqInvalid = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // Missing type/event_type
        heart_rate: 90,
      }),
    });

    const resInvalid = await handleV1ApiRequest(reqInvalid);
    assert.equal(resInvalid.status, 400);
    const body = await resInvalid.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "INVALID_EVENT");
    assert.ok(Array.isArray(body.error.details));
  });

  it("rejects expired gateway packets with 400 EXPIRED_PACKET without escalating", async () => {
    const expiredPacket = {
      packet_id: "pkt_expired_e2e_001",
      event_type: "FALL_DETECTED",
      timestamp: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
      ttl_seconds: 300, // 5 min TTL -> expired 55 mins ago
      response_state: "NO_RESPONSE",
    };

    const reqExpired = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(expiredPacket),
    });

    const resExpired = await handleV1ApiRequest(reqExpired);
    assert.equal(resExpired.status, 400);
    const body = await resExpired.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "EXPIRED_PACKET");
    assert.equal(db.alerts.size, 0);
  });

  it("returns 409 when attempting illegal transitions on a resolved alert", async () => {
    const alert = db.createAlert({
      event_id: "evt_resolved_test",
      user_id: "usr_grandma_demo",
      status: "RESOLVED",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
      resolved_at: new Date().toISOString(),
    });

    const reqIllegalAck = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ responder_id: "usr_caregiver_01" }),
    });

    const resIllegalAck = await handleV1ApiRequest(reqIllegalAck);
    assert.equal(resIllegalAck.status, 409);
    const body = await resIllegalAck.json();
    assert.equal(body.error.code, "INVALID_STATE_TRANSITION");
  });

  it("returns 404 for non-existent alerts in detail, acknowledge, call, contact, and resolve routes", async () => {
    const fakeId = "alt_non_existent_999";

    const endpoints = [
      { url: `http://localhost/api/v1/alerts/${fakeId}`, method: "GET" },
      { url: `http://localhost/api/v1/alerts/${fakeId}/acknowledge`, method: "POST" },
      { url: `http://localhost/api/v1/alerts/${fakeId}/resolve`, method: "POST" },
      { url: `http://localhost/api/v1/alerts/${fakeId}/call`, method: "POST" },
      { url: `http://localhost/api/v1/alerts/${fakeId}/contact-caregiver`, method: "POST" },
    ];

    for (const ep of endpoints) {
      const res = await handleV1ApiRequest(new Request(ep.url, { method: ep.method }));
      assert.equal(res.status, 404, `Endpoint ${ep.method} ${ep.url} must return 404`);
      const body = await res.json();
      assert.equal(body.ok, false);
      assert.equal(body.error.code, "NOT_FOUND");
    }
  });
});
