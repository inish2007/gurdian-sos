import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { resolveIdempotencyKey } from "../common/idempotency";
import { db } from "@/db";

describe("Idempotency Support across Event Ingestion", () => {
  beforeEach(() => {
    db.reset();
  });

  it("prioritizes Idempotency-Key HTTP header over client_event_id in body", () => {
    const reqBoth = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "hdr_authoritative_key_123",
      },
      body: JSON.stringify({
        type: "FALL_DETECTED",
        client_event_id: "body_secondary_key_456",
      }),
    });

    const signal = resolveIdempotencyKey(reqBoth, "body_secondary_key_456");
    assert.equal(signal.source, "HEADER");
    assert.equal(signal.key, "hdr_authoritative_key_123");

    // When only body key is provided
    const reqBodyOnly = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "FALL_DETECTED",
        client_event_id: "body_only_key_789",
      }),
    });

    const signalBodyOnly = resolveIdempotencyKey(reqBodyOnly, "body_only_key_789");
    assert.equal(signalBodyOnly.source, "BODY");
    assert.equal(signalBodyOnly.key, "body_only_key_789");
  });

  it("returns original event_id on retries with Idempotency-Key header", async () => {
    const headerKey = "hdr_test_replay_001";
    const payload = {
      type: "FALL_DETECTED",
      heart_rate: 130,
      location_label: "Living Room",
    };

    // First request
    const req1 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": headerKey,
      },
      body: JSON.stringify(payload),
    });

    const res1 = await handleV1ApiRequest(req1);
    assert.equal(res1.status, 201);
    const body1 = await res1.json();
    assert.equal(body1.ok, true);
    const originalEventId = body1.data.event_id;

    // Retry request (near-identical or exact)
    const req2 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": headerKey,
      },
      body: JSON.stringify({
        ...payload,
        heart_rate: 132, // slight difference in payload
      }),
    });

    const res2 = await handleV1ApiRequest(req2);
    const body2 = await res2.json();

    assert.equal(body2.ok, true);
    assert.equal(body2.data.event_id, originalEventId);
    assert.equal(db.events.size, 1);
  });

  it("returns original event_id on retries with client_event_id in body", async () => {
    const clientEventId = "device_pkt_9999";
    const payload = {
      client_event_id: clientEventId,
      type: "MANUAL_SOS",
      location_label: "Garden",
    };

    // First request
    const req1 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res1 = await handleV1ApiRequest(req1);
    const body1 = await res1.json();
    const eventId1 = body1.data.event_id;

    // Retry request
    const req2 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res2 = await handleV1ApiRequest(req2);
    const body2 = await res2.json();

    assert.equal(body2.data.event_id, eventId1);
    assert.equal(db.events.size, 1);
  });

  it("ensures duplicate event retries never duplicate alerts", async () => {
    const headerKey = "idemp_alert_guard_111";
    const payload = {
      type: "FALL_DETECTED",
      heart_rate: 140,
      risk: {
        score: 95,
        status: "EMERGENCY",
        reasons: ["fall detected", "high heart rate"],
      },
    };

    // 1. Initial event ingestion
    const req1 = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": headerKey,
      },
      body: JSON.stringify(payload),
    });

    const res1 = await handleV1ApiRequest(req1);
    const body1 = await res1.json();
    const eventId = body1.data.event_id;

    // 2. Alert is created for this emergency event (simulating Alert Escalation step)
    const alert = db.createAlert({
      event_id: eventId,
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    assert.equal(db.alerts.size, 1);

    // 3. Retry event ingestion with the same idempotency signal
    const reqRetry = new Request("http://localhost/api/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": headerKey,
      },
      body: JSON.stringify(payload),
    });

    const resRetry = await handleV1ApiRequest(reqRetry);
    const bodyRetry = await resRetry.json();

    // 4. Verify result is idempotent and alert count is unchanged
    assert.equal(bodyRetry.ok, true);
    assert.equal(bodyRetry.data.event_id, eventId);
    assert.equal(db.events.size, 1, "Events count must remain 1");
    assert.equal(db.alerts.size, 1, "Alerts count must remain 1 (no duplicate alert)");
    assert.equal(db.getAlertByEventId(eventId)?.id, alert.id);
  });
});
