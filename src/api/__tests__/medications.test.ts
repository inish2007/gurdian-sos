import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/db";
import { seedDemoData } from "@/db/seed";
import { handleV1ApiRequest } from "@/api";

describe("Medication Schedules & Reminder System (CONTEXT.md §3 & §4B)", () => {
  beforeEach(() => {
    db.reset();
    seedDemoData(db);
  });

  it("GET /api/v1/medications returns seeded schedules and recent doses", async () => {
    const req = new Request("http://localhost/api/v1/medications?user_id=usr_12345");
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.user_id, "usr_12345");
    assert.ok(Array.isArray(body.data.schedules));
    assert.ok(body.data.schedules.length >= 2);
    assert.ok(body.data.schedules.some((s: { name: string }) => s.name.includes("Metformin")));
    assert.ok(Array.isArray(body.data.recent_doses));
    assert.ok(body.data.recent_doses.length >= 2);
  });

  it("POST /api/v1/medications successfully creates a new medication schedule", async () => {
    const payload = {
      user_id: "usr_12345",
      name: "Vitamin D3 60000 IU",
      dosage: "60000 IU — weekly on Sundays",
      times: ["10:00"],
      timezone: "Asia/Kolkata",
      critical: false,
      active: true,
    };

    const req = new Request("http://localhost/api/v1/medications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(body.data.schedule.id.startsWith("med_"));
    assert.equal(body.data.schedule.name, "Vitamin D3 60000 IU");
    assert.deepEqual(body.data.schedule.times, ["10:00"]);
    assert.equal(body.data.schedule.active, true);

    // Verify stored in DB
    const saved = db.getMedication(body.data.schedule.id);
    assert.ok(saved);
    assert.equal(saved?.name, "Vitamin D3 60000 IU");
  });

  it("POST /api/v1/medications rejects payload without name or times", async () => {
    const invalidPayload = {
      dosage: "10mg",
      // missing name and times
    };

    const req = new Request("http://localhost/api/v1/medications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invalidPayload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 400);

    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "BAD_REQUEST");
  });

  it("PATCH /api/v1/medications/:id updates schedule times and active state", async () => {
    const patchPayload = {
      times: ["08:30", "20:30"],
      dosage: "500mg — revised with breakfast & dinner",
      active: true,
    };

    const req = new Request("http://localhost/api/v1/medications/med_demo_metformin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patchPayload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.deepEqual(body.data.schedule.times, ["08:30", "20:30"]);
    assert.equal(body.data.schedule.dosage, "500mg — revised with breakfast & dinner");

    // Verify persistence
    const updated = db.getMedication("med_demo_metformin");
    assert.deepEqual(updated?.times, ["08:30", "20:30"]);
  });

  it("POST /api/v1/medications/:id/dose records TAKEN dose response", async () => {
    const dosePayload = {
      status: "TAKEN",
      scheduled_for: "2026-08-27T20:00:00.000Z",
      responded_at: "2026-08-27T20:02:15.000Z",
      source: "web",
    };

    const req = new Request("http://localhost/api/v1/medications/med_demo_metformin/dose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dosePayload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.dose.status, "TAKEN");
    assert.equal(body.data.dose.schedule_id, "med_demo_metformin");
    assert.equal(body.data.dose.source, "web");
  });

  it("POST /api/v1/medications/:id/dose with MISSED creates a timeline entry ONLY (NO alert escalation)", async () => {
    const initialAlertsCount = db.alerts.size;
    const initialActiveAlerts = db.listActiveAlerts().length;

    const missedPayload = {
      status: "MISSED",
      scheduled_for: "2026-08-27T08:00:00.000Z",
      responded_at: "2026-08-27T09:30:00.000Z",
      source: "web",
    };

    const req = new Request("http://localhost/api/v1/medications/med_demo_metformin/dose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(missedPayload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.dose.status, "MISSED");
    assert.ok(body.data.timeline_entry);
    assert.equal(body.data.timeline_entry.stage, "MEDICATION_LOGGED");
    assert.ok(body.data.timeline_entry.title.includes("Missed Medication: Metformin"));

    // CRITICAL LOCKED GUARDRAIL CHECK (CONTEXT.md §6.3):
    // Missed dose MUST NOT create new alerts or alter active alert counts
    assert.equal(db.alerts.size, initialAlertsCount, "Missed medication must not create a new alert record");
    assert.equal(
      db.listActiveAlerts().length,
      initialActiveAlerts,
      "Missed medication must not escalate alert lifecycle"
    );
  });

  it("POST /api/v1/medications/:id/dose with SKIPPED creates a timeline entry without escalating", async () => {
    const skippedPayload = {
      status: "SKIPPED",
      scheduled_for: "2026-08-27T09:00:00.000Z",
      responded_at: "2026-08-27T09:05:00.000Z",
      source: "web",
    };

    const req = new Request("http://localhost/api/v1/medications/med_demo_amlodipine/dose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(skippedPayload),
    });

    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 201);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.dose.status, "SKIPPED");
    assert.ok(body.data.timeline_entry);
    assert.ok(body.data.timeline_entry.title.includes("Skipped Medication"));
  });

  it("Caregiver Read Model (GET /api/v1/alerts/:id) joins patient medications and dose records", async () => {
    const req = new Request("http://localhost/api/v1/alerts/alt_demo_emergency_01");
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(body.data.medications);
    assert.ok(Array.isArray(body.data.medications.schedules));
    assert.ok(body.data.medications.schedules.length >= 2);
    assert.ok(body.data.medications.schedules.some((s: { name: string }) => s.name.includes("Metformin")));
    assert.ok(Array.isArray(body.data.medications.recent_doses));
    assert.ok(body.data.medications.recent_doses.length >= 2);
  });

  it("returns 404 for unknown medication IDs in patch and dose routes", async () => {
    const reqPatch = new Request("http://localhost/api/v1/medications/med_nonexistent_999", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Unknown" }),
    });
    const resPatch = await handleV1ApiRequest(reqPatch);
    assert.equal(resPatch.status, 404);

    const reqDose = new Request("http://localhost/api/v1/medications/med_nonexistent_999/dose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "TAKEN" }),
    });
    const resDose = await handleV1ApiRequest(reqDose);
    assert.equal(resDose.status, 404);
  });
});
