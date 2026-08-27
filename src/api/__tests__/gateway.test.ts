import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { db } from "@/db";

describe("Gateway / Offline Ingestion (POST /api/v1/gateway/events)", () => {
  beforeEach(() => {
    db.reset();
  });

  it("successfully ingests a valid offline BLE mesh packet and maps to emergency alert", async () => {
    const now = Date.now();
    const packet = {
      packet_id: "pkt_mesh_gw_001",
      event_id: "evt_offline_device_001",
      sender_pseudonym: "p_84f2",
      event_type: "FALL_DETECTED",
      timestamp: new Date(now).toISOString(),
      expires_at: new Date(now + 10 * 60 * 1000).toISOString(), // 10 mins in future
      urgency: "HIGH",
      heart_rate: 126,
      spo2: 89,
      location: {
        lat: 12.9716,
        lng: 77.5946,
        accuracy_m: 35,
      },
      response_state: "NO_RESPONSE",
      relay_id: "relay_phone_alpha",
      gateway_id: "gw_station_01",
    };

    const req = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(packet),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(body.data.event_id);
    assert.ok(body.data.alert_id);
    assert.equal(body.data.alert_status, "ESCALATING");
    assert.equal(body.data.source, "GATEWAY");

    // Verify stored event in DB
    const event = db.getEvent(body.data.event_id);
    assert.ok(event);
    assert.equal(event.event_type, "FALL_DETECTED");
    assert.equal(event.source, "GATEWAY");
    assert.equal(event.user_id, "usr_p_84f2"); // Resolved from pseudonym without requiring raw PII

    // Verify stored alert in DB
    const alert = db.getAlert(body.data.alert_id);
    assert.ok(alert);
    assert.equal(alert.status, "ESCALATING");
    assert.equal(alert.urgency, "HIGH");

    // Verify delivery attempt record
    const deliveries = db.getDeliveryAttemptsByAlert(alert.id);
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0]?.transport, "GATEWAY");
    assert.equal(deliveries[0]?.packet_id, "pkt_mesh_gw_001");
    assert.equal(deliveries[0]?.relay_id, "relay_phone_alpha");
    assert.equal(deliveries[0]?.gateway_id, "gw_station_01");
    assert.equal(deliveries[0]?.status, "DELIVERED");

    // Verify timeline entry
    const timeline = db.getTimelineByAlert(alert.id);
    assert.ok(timeline.length >= 1);
    assert.ok(timeline.some((t) => t.title.includes("Gateway")));
  });

  it("rejects expired gateway packets with 400 EXPIRED_PACKET and records delivery attempt", async () => {
    const expiredTimestamp = new Date(Date.now() - 30 * 60 * 1000).toISOString(); // 30 mins ago
    const expiredAt = new Date(Date.now() - 15 * 60 * 1000).toISOString(); // expired 15 mins ago

    const packet = {
      packet_id: "pkt_expired_999",
      event_type: "FALL_DETECTED",
      timestamp: expiredTimestamp,
      expires_at: expiredAt,
      response_state: "NO_RESPONSE",
      relay_id: "relay_02",
      gateway_id: "gw_01",
    };

    const req = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(packet),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 400);

    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "EXPIRED_PACKET");
    assert.equal(body.error.details.packet_id, "pkt_expired_999");

    // Ensure NO events or alerts were created for the expired packet
    assert.equal(db.events.size, 0);
    assert.equal(db.alerts.size, 0);

    // Ensure delivery attempt was recorded as EXPIRED
    const deliveryRecords = Array.from(db.deliveryAttempts.values());
    assert.equal(deliveryRecords.length, 1);
    assert.equal(deliveryRecords[0]?.status, "EXPIRED");
    assert.equal(deliveryRecords[0]?.packet_id, "pkt_expired_999");
  });

  it("deduplicates replayed gateway packets using shared idempotency mechanism", async () => {
    const packet = {
      packet_id: "pkt_replay_test_555",
      event_type: "MANUAL_SOS",
      timestamp: new Date().toISOString(),
      ttl_seconds: 600,
      response_state: "HELP",
      relay_id: "relay_hop_1",
      gateway_id: "gw_alpha",
    };

    // First transmission
    const req1 = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(packet),
    });

    const res1 = await handleV1ApiRequest(req1);
    assert.equal(res1.status, 201);
    const body1 = await res1.json();
    const originalEventId = body1.data.event_id;
    const originalAlertId = body1.data.alert_id;

    assert.equal(db.events.size, 1);
    assert.equal(db.alerts.size, 1);

    // Replay / Duplicate packet from another relay node
    const req2 = new Request("http://localhost/api/v1/gateway/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...packet,
        relay_id: "relay_hop_2_duplicate", // relayed via a different node
      }),
    });

    const res2 = await handleV1ApiRequest(req2);
    const body2 = await res2.json();

    // Replay must return the original result
    assert.equal(body2.ok, true);
    assert.equal(body2.data.event_id, originalEventId);
    assert.equal(body2.data.alert_id, originalAlertId);

    // Must NOT create duplicate event or alert
    assert.equal(db.events.size, 1, "Must not duplicate events");
    assert.equal(db.alerts.size, 1, "Must not duplicate alerts");

    // Both delivery attempts should be logged
    const deliveries = Array.from(db.deliveryAttempts.values());
    assert.equal(deliveries.length, 2, "Both gateway delivery attempts must be logged");
  });
});
