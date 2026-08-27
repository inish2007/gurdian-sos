import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { db } from "@/db";

describe("Caregiver Actions - Simulated Call & Outreach", () => {
  beforeEach(() => {
    db.reset();
  });

  it("POST /api/v1/alerts/:alert_id/call records simulated call with delivery attempt and timeline", async () => {
    const alert = db.createAlert({
      event_id: "evt_call_test_01",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    const req = new Request(`http://localhost/api/v1/alerts/${alert.id}/call`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
      }),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.is_simulated, true);
    assert.equal(body.data.action.action_type, "CALL_PATIENT");
    assert.equal(body.data.action.is_simulated, true);
    assert.ok(body.data.delivery_attempt);
    assert.equal(body.data.delivery_attempt.transport, "SMS");

    // Verify DB state
    const actions = db.getActionsByAlert(alert.id);
    assert.equal(actions.length, 1);
    assert.equal(actions[0]?.is_simulated, true);

    const deliveries = db.getDeliveryAttemptsByAlert(alert.id);
    assert.equal(deliveries.length, 1);
    assert.ok(deliveries[0]?.error_message?.includes("Simulated"));

    const timeline = db.getTimelineByAlert(alert.id);
    assert.equal(timeline.length, 1);
    assert.equal(timeline[0]?.stage, "ACTION_PERFORMED");
    assert.ok(timeline[0]?.title.includes("Call Patient (Simulated)"));

    // Verify it shows up in GET /api/v1/alerts/:id
    const detailReq = new Request(`http://localhost/api/v1/alerts/${alert.id}`, { method: "GET" });
    const detailRes = await handleV1ApiRequest(detailReq);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.data.actions.length, 1);
    assert.equal(detailBody.data.delivery.attempts.length, 1);
    assert.equal(detailBody.data.timeline.length, 1);
  });

  it("POST /api/v1/alerts/:alert_id/contact-caregiver records simulated caregiver outreach", async () => {
    const alert = db.createAlert({
      event_id: "evt_contact_test_02",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01", "usr_caregiver_02"],
    });

    const req = new Request(`http://localhost/api/v1/alerts/${alert.id}/contact-caregiver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
        recipient_id: "usr_caregiver_02",
        message: "Please check on Grandma, I am stuck in traffic.",
      }),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.is_simulated, true);
    assert.equal(body.data.action.action_type, "CONTACT_CAREGIVER");
    assert.equal(body.data.action.is_simulated, true);
    assert.ok(body.data.delivery_attempt);
    assert.equal(body.data.delivery_attempt.transport, "FCM");

    // Verify DB state
    const actions = db.getActionsByAlert(alert.id);
    assert.equal(actions.length, 1);
    assert.equal(actions[0]?.action_type, "CONTACT_CAREGIVER");

    const deliveries = db.getDeliveryAttemptsByAlert(alert.id);
    assert.equal(deliveries.length, 1);
    assert.ok(deliveries[0]?.error_message?.includes("Simulated"));

    const timeline = db.getTimelineByAlert(alert.id);
    assert.equal(timeline.length, 1);
    assert.ok(timeline[0]?.title.includes("Contact Caregiver (Simulated)"));
  });

  it("returns 404 for call and contact endpoints on non-existent alert IDs", async () => {
    const reqCall = new Request("http://localhost/api/v1/alerts/alt_unknown_123/call", { method: "POST" });
    const resCall = await handleV1ApiRequest(reqCall);
    assert.equal(resCall.status, 404);

    const reqContact = new Request("http://localhost/api/v1/alerts/alt_unknown_123/contact-caregiver", { method: "POST" });
    const resContact = await handleV1ApiRequest(reqContact);
    assert.equal(resContact.status, 404);
  });
});
