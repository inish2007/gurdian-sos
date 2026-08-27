import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleV1ApiRequest } from "../v1/router";
import { realtimeBroker } from "../common/realtime";
import { db } from "@/db";

describe("Caregiver Realtime Updates - SSE & Delta Polling", () => {
  beforeEach(() => {
    db.reset();
  });

  it("GET /api/v1/alerts/poll returns recent delta messages and active alerts", async () => {
    // 1. Create an alert
    const alert = db.createAlert({
      event_id: "evt_realtime_01",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    // 2. Broadcast a state change via broker
    realtimeBroker.notifyAlertStateChange(alert.id, "ALERT_ESCALATED", { note: "High urgency fall" });

    // 3. Poll for messages
    const pollReq = new Request("http://localhost/api/v1/alerts/poll", { method: "GET" });
    const pollRes = await handleV1ApiRequest(pollReq);
    assert.equal(pollRes.status, 200);

    const pollBody = await pollRes.json();
    assert.equal(pollBody.ok, true);
    assert.ok(Array.isArray(pollBody.data.messages));
    assert.ok(pollBody.data.messages.length >= 1);
    assert.equal(pollBody.data.messages[pollBody.data.messages.length - 1].alert_id, alert.id);
    assert.equal(pollBody.data.active_alerts.length, 1);
  });

  it("GET /api/v1/alerts/stream returns text/event-stream with initial active alerts snapshot", async () => {
    db.createAlert({
      event_id: "evt_realtime_02",
      user_id: "usr_grandma_demo",
      status: "ESCALATING",
      urgency: "HIGH",
      escalation_level: 1,
      assigned_responders: ["usr_caregiver_01"],
    });

    const abortController = new AbortController();
    const streamReq = new Request("http://localhost/api/v1/alerts/stream", {
      method: "GET",
      signal: abortController.signal,
    });

    const streamRes = await handleV1ApiRequest(streamReq);
    assert.equal(streamRes.status, 200);
    assert.equal(streamRes.headers.get("Content-Type"), "text/event-stream; charset=utf-8");

    const reader = streamRes.body?.getReader();
    assert.ok(reader);

    // Read the first chunk (INITIAL_STATE snapshot)
    const { value, done } = await reader.read();
    assert.equal(done, false);
    const text = new TextDecoder().decode(value);
    assert.ok(text.includes("event: INITIAL_STATE"));
    assert.ok(text.includes("activeAlerts"));

    abortController.abort();
  });
});
