import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { db } from "@/db";

describe("Role-Based Access Control (RBAC) - CONTEXT.md Section 3", () => {
  beforeEach(() => {
    db.reset();
  });

  it("blocks PATIENT role from caregiver mutations with 403 FORBIDDEN", async () => {
    const alert = db.createAlert({
      event_id: "evt_auth_01",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // 1. PATIENT trying to acknowledge alert
    const reqAck = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-Role": "PATIENT",
      },
    });

    const resAck = await handleV1ApiRequest(reqAck);
    assert.equal(resAck.status, 403);
    const bodyAck = await resAck.json();
    assert.equal(bodyAck.ok, false);
    assert.equal(bodyAck.error.code, "FORBIDDEN");

    // 2. PATIENT trying to resolve alert
    const reqResolve = new Request(`http://localhost/api/v1/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer demo-patient-token",
      },
    });

    const resResolve = await handleV1ApiRequest(reqResolve);
    assert.equal(resResolve.status, 403);
    const bodyResolve = await resResolve.json();
    assert.equal(bodyResolve.error.code, "FORBIDDEN");

    // Alert status must remain ESCALATING
    assert.equal(db.getAlert(alert.id)?.status, "ESCALATING");
  });

  it("allows CAREGIVER and RESPONDER roles to execute caregiver mutations", async () => {
    const alert = db.createAlert({
      event_id: "evt_auth_02",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // 1. CAREGIVER acknowledges alert
    const reqAck = new Request(`http://localhost/api/v1/alerts/${alert.id}/acknowledge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer demo-caregiver-token",
      },
    });

    const resAck = await handleV1ApiRequest(reqAck);
    assert.equal(resAck.status, 200);
    const bodyAck = await resAck.json();
    assert.equal(bodyAck.ok, true);
    assert.equal(bodyAck.data.status, "ACKNOWLEDGED");

    // 2. RESPONDER resolves alert
    const reqResolve = new Request(`http://localhost/api/v1/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-Role": "RESPONDER",
      },
    });

    const resResolve = await handleV1ApiRequest(reqResolve);
    assert.equal(resResolve.status, 200);
    const bodyResolve = await resResolve.json();
    assert.equal(bodyResolve.data.status, "RESOLVED");
  });

  it("resolves role from X-User-Id database lookup", async () => {
    // Seed user with CAREGIVER role
    db.users.set("usr_alice_caregiver", {
      id: "usr_alice_caregiver",
      name: "Alice",
      role: "CAREGIVER",
      mode: "GENERAL",
      language: "en",
      caregiver_ids: [],
      responder_ids: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const alert = db.createAlert({
      event_id: "evt_auth_03",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_alice_caregiver"],
    });

    const reqCall = new Request(`http://localhost/api/v1/alerts/${alert.id}/call`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-Id": "usr_alice_caregiver",
      },
    });

    const resCall = await handleV1ApiRequest(reqCall);
    assert.equal(resCall.status, 200);
    const bodyCall = await resCall.json();
    assert.equal(bodyCall.ok, true);
    assert.equal(bodyCall.data.action.actor_id, "usr_alice_caregiver");
  });
});
