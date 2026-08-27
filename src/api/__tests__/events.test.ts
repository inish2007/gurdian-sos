import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { db } from "@/db";

describe("POST /api/v1/events - Event Ingestion", () => {
  beforeEach(() => {
    db.reset();
  });

  it("successfully ingests and persists a valid snake_case event", async () => {
    const payload = {
      type: "FALL_DETECTED",
      confidence: 0.87,
      heart_rate: 124,
      spo2: 89,
      timestamp: "2026-08-27T10:05:00Z",
      location: {
        lat: 12.9716,
        lng: 77.5946,
        accuracy_m: 40,
      },
      voice_response: "NO_RESPONSE",
    };

    const req = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(body.data.event_id);
    assert.ok(body.data.event_id.startsWith("evt_"));

    // Verify stored event
    const stored = db.getEvent(body.data.event_id);
    assert.ok(stored);
    assert.equal(stored.event_type, "FALL_DETECTED");
    assert.equal(stored.confidence, 0.87);
    assert.equal(stored.heart_rate, 124);
    assert.equal(stored.spo2, 89);
    assert.equal(stored.location_lat, 12.9716);
    assert.equal(stored.location_lng, 77.5946);
    assert.equal(stored.location_accuracy_m, 40);
    assert.equal(stored.voice_response, "NO_RESPONSE");

    // Verify timeline entry was created
    assert.equal(db.timelineEntries.size, 1);

    // Verify NO alert was created at this step
    assert.equal(db.alerts.size, 0);
  });

  it("successfully ingests a camelCase event", async () => {
    const payload = {
      eventType: "HIGH_HEART_RATE",
      heartRate: 145,
      locationLabel: "Bedroom",
      source: "BLE_MESH",
    };

    const req = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);

    const stored = db.getEvent(body.data.event_id);
    assert.ok(stored);
    assert.equal(stored.event_type, "HIGH_HEART_RATE");
    assert.equal(stored.heart_rate, 145);
    assert.equal(stored.location_label, "Bedroom");
    assert.equal(stored.source, "BLE_MESH");
  });

  it("stores included risk assessment payload as-is in risk_assessments", async () => {
    const payload = {
      type: "FALL_DETECTED",
      heart_rate: 130,
      risk: {
        score: 95,
        status: "EMERGENCY",
        reasons: ["fall detected", "high heart rate"],
      },
    };

    const req = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    const eventId = body.data.event_id;

    // Verify risk assessment was stored as-is without recomputing
    const storedRisk = db.getRiskAssessmentByEventId(eventId);
    assert.ok(storedRisk);
    assert.equal(storedRisk.risk_score, 95);
    assert.equal(storedRisk.status, "EMERGENCY");
    assert.deepEqual(storedRisk.reasons, ["fall detected", "high heart rate"]);
    assert.equal(storedRisk.intervention_required, true);
  });

  it("handles duplicate event submissions idempotently using client_event_id", async () => {
    const payload = {
      client_event_id: "client_device_evt_888",
      type: "MANUAL_SOS",
      location_label: "Kitchen",
    };

    const req1 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const res1 = await handleV1ApiRequest(req1);
    const body1 = await res1.json();

    const req2 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const res2 = await handleV1ApiRequest(req2);
    const body2 = await res2.json();

    assert.equal(body1.data.event_id, body2.data.event_id);
    assert.equal(db.events.size, 1);
  });

  it("rejects invalid payloads with 400 and INVALID_EVENT error code", async () => {
    // 1. Missing event type
    const reqMissingType = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confidence: 0.9 }),
    });
    const resMissingType = await handleV1ApiRequest(reqMissingType);
    assert.equal(resMissingType.status, 400);
    const errBody1 = await resMissingType.json();
    assert.equal(errBody1.ok, false);
    assert.equal(errBody1.error.code, "INVALID_EVENT");
    assert.ok(Array.isArray(errBody1.error.details));
    assert.ok(errBody1.error.details.length > 0);

    // 2. Malformed JSON
    const reqMalformed = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ not a json",
    });
    const resMalformed = await handleV1ApiRequest(reqMalformed);
    assert.equal(resMalformed.status, 400);
    const errBody2 = await resMalformed.json();
    assert.equal(errBody2.ok, false);
    assert.equal(errBody2.error.code, "INVALID_EVENT");

    // 3. Out-of-range vitals
    const reqInvalidVitals = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "FALL_DETECTED", heart_rate: 999 }),
    });
    const resInvalidVitals = await handleV1ApiRequest(reqInvalidVitals);
    assert.equal(resInvalidVitals.status, 400);
    const errBody3 = await resInvalidVitals.json();
    assert.equal(errBody3.ok, false);
    assert.equal(errBody3.error.code, "INVALID_EVENT");
  });
});
