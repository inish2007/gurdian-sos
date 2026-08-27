import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { transitionAlertState } from "../common/state-machine";
import { ApiError } from "../common/response";
import { db } from "@/db";

describe("Caregiver Actions - Acknowledge & Resolve Lifecycle", () => {
  beforeEach(() => {
    db.reset();
  });

  it("successfully acknowledges an active escalating alert and is safe on duplicate calls", async () => {
    // 1. Setup an escalating alert
    const alert = db.createAlert({
      event_id: "evt_ack_01",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    const initialTimelineCount = db.timelineEntries.size;
    const initialAckCount = db.alertAcknowledgments.size;

    // 2. First Acknowledge call
    const reqAck1 = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responder_id: "usr_caregiver_01",
        responder_name: "Caregiver Alice",
        note: "I have acknowledged the emergency.",
      }),
    });

    const resAck1 = await handleV1ApiRequest(reqAck1);
    assert.equal(resAck1.status, 200);
    const bodyAck1 = await resAck1.json();
    assert.equal(bodyAck1.ok, true);
    assert.equal(bodyAck1.data.status, "ACKNOWLEDGED");
    assert.equal(bodyAck1.data.alert.status, "ACKNOWLEDGED");
    assert.ok(bodyAck1.data.acknowledgment);

    // Verify DB state
    assert.equal(db.getAlert(alert.id)?.status, "ACKNOWLEDGED");
    assert.equal(db.alertAcknowledgments.size, initialAckCount + 1);
    assert.equal(db.timelineEntries.size, initialTimelineCount + 1);

    // 3. Second Duplicate Acknowledge call (must be idempotent & safe)
    const reqAck2 = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responder_id: "usr_caregiver_01",
        responder_name: "Caregiver Alice",
        note: "Duplicate acknowledge click.",
      }),
    });

    const resAck2 = await handleV1ApiRequest(reqAck2);
    assert.equal(resAck2.status, 200);
    const bodyAck2 = await resAck2.json();
    assert.equal(bodyAck2.ok, true);
    assert.equal(bodyAck2.data.status, "ACKNOWLEDGED");

    // Must NOT double-record acknowledgments or timeline entries
    assert.equal(db.alertAcknowledgments.size, initialAckCount + 1, "Acknowledgments must not duplicate");
    assert.equal(db.timelineEntries.size, initialTimelineCount + 1, "Timeline entries must not duplicate");
  });

  it("successfully resolves an acknowledged alert and is safe on duplicate calls", async () => {
    // 1. Setup an acknowledged alert
    const alert = db.createAlert({
      event_id: "evt_res_02",
      user_id: "usr_grandma_demo",
      status: "ACKNOWLEDGED",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    const initialTimelineCount = db.timelineEntries.size;

    // 2. Resolve call
    const reqResolve1 = new Request(`http://localhost/api/v1/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
        note: "Situation handled. Grandma is safe.",
      }),
    });

    const resResolve1 = await handleV1ApiRequest(reqResolve1);
    assert.equal(resResolve1.status, 200);
    const bodyResolve1 = await resResolve1.json();
    assert.equal(bodyResolve1.ok, true);
    assert.equal(bodyResolve1.data.status, "RESOLVED");
    assert.equal(bodyResolve1.data.alert.status, "RESOLVED");
    assert.equal(db.getAlert(alert.id)?.status, "RESOLVED");
    assert.equal(db.timelineEntries.size, initialTimelineCount + 1);

    // 3. Duplicate Resolve call (must be idempotent & safe)
    const reqResolve2 = new Request(`http://localhost/api/v1/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
      }),
    });

    const resResolve2 = await handleV1ApiRequest(reqResolve2);
    assert.equal(resResolve2.status, 200);
    const bodyResolve2 = await resResolve2.json();
    assert.equal(bodyResolve2.ok, true);
    assert.equal(bodyResolve2.data.status, "RESOLVED");
    assert.equal(db.timelineEntries.size, initialTimelineCount + 1, "Timeline entries must not duplicate on resolve retry");
  });

  it("prevents resolved alerts from re-entering escalation or being re-acknowledged", async () => {
    // 1. Create already resolved alert
    const alert = db.createAlert({
      event_id: "evt_res_03",
      user_id: "usr_grandma_demo",
      status: "RESOLVED",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
      resolved_at: new Date().toISOString(),
    });

    // 2. Acknowledge attempt on RESOLVED alert must return 409
    const reqAck = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ responder_id: "usr_caregiver_01" }),
    });

    const resAck = await handleV1ApiRequest(reqAck);
    assert.equal(resAck.status, 409);
    const errBody = await resAck.json();
    assert.equal(errBody.ok, false);
    assert.equal(errBody.error.code, "INVALID_STATE_TRANSITION");

    // 3. Direct transition attempt to ESCALATING must throw 409
    assert.throws(
      () => transitionAlertState(alert.id, "ESCALATING"),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 409);
        assert.equal(err.code, "INVALID_STATE_TRANSITION");
        return true;
      }
    );

    // Alert status remains RESOLVED
    assert.equal(db.getAlert(alert.id)?.status, "RESOLVED");
  });
});
