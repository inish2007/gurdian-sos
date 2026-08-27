import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { transitionAlertState } from "../common/state-machine";
import { ApiError } from "../common/response";
import { db } from "@/db";

describe("Alert State Machine & Intervention Responses", () => {
  beforeEach(() => {
    db.reset();
  });

  it("POST /api/v1/interventions/:id/response with HELP creates and escalates an emergency alert", async () => {
    const interventionId = "int_test_help_01";
    const req = new Request(`http://localhost/api/v1/interventions/${interventionId}/response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: "HELP" }),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.intervention_id, interventionId);
    assert.equal(body.data.status, "HELP");
    assert.equal(body.data.alert_status, "ESCALATING");
    assert.equal(body.data.escalated, true);
    assert.ok(body.data.alert_id);

    // Verify alert in DB
    const alert = db.getAlert(body.data.alert_id);
    assert.ok(alert);
    assert.equal(alert.status, "ESCALATING");
    assert.equal(db.alerts.size, 1);
  });

  it("POST /api/v1/interventions/:id/response with NO_RESPONSE creates and escalates an emergency alert", async () => {
    const interventionId = "int_test_no_resp_02";
    const req = new Request(`http://localhost/api/v1/interventions/${interventionId}/response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: "NO_RESPONSE" }),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.status, "NO_RESPONSE");
    assert.equal(body.data.alert_status, "ESCALATING");
    assert.equal(body.data.escalated, true);
    assert.ok(body.data.alert_id);

    const alert = db.getAlert(body.data.alert_id);
    assert.ok(alert);
    assert.equal(alert.status, "ESCALATING");
  });

  it("POST /api/v1/interventions/:id/response with OK does NOT create an alert", async () => {
    const interventionId = "int_test_ok_03";
    const req = new Request(`http://localhost/api/v1/interventions/${interventionId}/response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: "OK" }),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.status, "OK");
    assert.equal(body.data.escalated, false);
    assert.equal(body.data.alert_id, undefined);

    // Verify 0 alerts created
    assert.equal(db.alerts.size, 0);

    // Verify intervention stored as OK
    const intervention = db.getIntervention(interventionId);
    assert.ok(intervention);
    assert.equal(intervention.status, "OK");
    assert.equal(intervention.response_value, "OK");
  });

  it("enforces strict alert state machine transitions and rejects invalid transitions with 409", async () => {
    // 1. Create alert in CREATED state
    const alert = db.createAlert({
      event_id: "evt_test_state_1",
      user_id: "usr_grandma_demo",
      status: "CREATED",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // Valid: CREATED -> ESCALATING
    const step1 = transitionAlertState(alert.id, "ESCALATING");
    assert.equal(step1.status, "ESCALATING");

    // Valid: ESCALATING -> PENDING_ACK
    const step2 = transitionAlertState(alert.id, "PENDING_ACK");
    assert.equal(step2.status, "PENDING_ACK");

    // Valid: PENDING_ACK -> ACKNOWLEDGED
    const step3 = transitionAlertState(alert.id, "ACKNOWLEDGED");
    assert.equal(step3.status, "ACKNOWLEDGED");

    // Valid: ACKNOWLEDGED -> RESOLVED
    const step4 = transitionAlertState(alert.id, "RESOLVED");
    assert.equal(step4.status, "RESOLVED");

    // INVALID: RESOLVED -> ESCALATING (must throw 409)
    assert.throws(
      () => transitionAlertState(alert.id, "ESCALATING"),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 409);
        assert.equal(err.code, "INVALID_STATE_TRANSITION");
        return true;
      }
    );

    // INVALID: RESOLVED -> ACKNOWLEDGED (must throw 409)
    assert.throws(
      () => transitionAlertState(alert.id, "ACKNOWLEDGED"),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 409);
        return true;
      }
    );
  });

  it("handles acknowledge and resolve API endpoints enforcing legal transitions", async () => {
    // 1. Create alert in ESCALATING state
    const alert = db.createAlert({
      event_id: "evt_test_api_01",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // 2. Acknowledge endpoint
    const reqAck = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responder_id: "usr_caregiver_01",
        responder_name: "Alice",
        note: "I have spoken with Grandma, headed over now.",
      }),
    });

    const resAck = await handleV1ApiRequest(reqAck);
    assert.equal(resAck.status, 200);
    const bodyAck = await resAck.json();
    assert.equal(bodyAck.ok, true);
    assert.equal(bodyAck.data.alert.status, "ACKNOWLEDGED");

    // 3. Resolve endpoint
    const reqResolve = new Request(`http://localhost/api/v1/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor_id: "usr_caregiver_01",
        note: "Grandma is fine and resting.",
      }),
    });

    const resResolve = await handleV1ApiRequest(reqResolve);
    assert.equal(resResolve.status, 200);
    const bodyResolve = await resResolve.json();
    assert.equal(bodyResolve.ok, true);
    assert.equal(bodyResolve.data.alert.status, "RESOLVED");

    // 4. Attempting to acknowledge an already RESOLVED alert must return 409
    const reqAckAfterResolve = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ responder_id: "usr_caregiver_01" }),
    });

    const resAckAfterResolve = await handleV1ApiRequest(reqAckAfterResolve);
    assert.equal(resAckAfterResolve.status, 409);
    const errBody = await resAckAfterResolve.json();
    assert.equal(errBody.ok, false);
    assert.equal(errBody.error.code, "INVALID_STATE_TRANSITION");
  });
});
