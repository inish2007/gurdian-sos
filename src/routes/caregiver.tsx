import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import {
  AlertTriangle,
  PhoneCall,
  UserCheck,
  CheckCircle2,
  Clock,
  MapPin,
  Heart,
  Activity,
  Send,
  Radio,
  Sparkles,
  Shield,
  History,
  AlertOctagon,
  WifiOff,
} from "lucide-react";
import type { Alert } from "@/lib/store";

export const Route = createFileRoute("/caregiver")({
  head: () => ({
    meta: [
      { title: "Caregiver Dashboard — AI Guardian" },
      {
        name: "description",
        content: "Live caregiver emergency escalation, delivery tracking, and triage dashboard.",
      },
    ],
  }),
  component: CaregiverDashboard,
});

export function CaregiverDashboard() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isTriggering, setIsTriggering] = useState<boolean>(false);

  // Poll alerts every 1.5s
  const fetchAlerts = useCallback(async () => {
    try {
      const res = await fetch("/api/alerts");
      if (res.ok) {
        const data = (await res.json()) as Alert[];
        setAlerts(data);
      }
    } catch {
      try {
        const { store } = await import("@/lib/store");
        setAlerts(store.getAllAlerts());
      } catch (err) {
        console.error("Failed to fetch alerts:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 1500);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  // Active alert is the latest one that is not yet RESOLVED
  const activeAlert = alerts.find((a) => a.status !== "RESOLVED") ?? alerts[0];
  const isCurrentlyActive = activeAlert && activeAlert.status !== "RESOLVED";
  const isWaitingForConnectivity = activeAlert?.status === "WAITING_FOR_CONNECTIVITY";

  // Action handlers
  const handleAcknowledge = async (alertId: string) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}/acknowledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ responder_id: "cg_ravi_01" }),
      });
      if (res.ok) {
        setActionFeedback("✓ Alert acknowledged — escalation paused.");
        fetchAlerts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolve = async (alertId: string) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          responder_id: "cg_ravi_01",
          resolution_note: "Caregiver attended to patient, situation resolved.",
        }),
      });
      if (res.ok) {
        setActionFeedback("✓ Alert resolved and closed.");
        fetchAlerts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCall = async (alertId: string) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}/call`, { method: "POST" });
      if (res.ok) {
        setActionFeedback("📞 Calling patient device now...");
        fetchAlerts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleContactCaregiver = async (alertId: string) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}/contact-caregiver`, { method: "POST" });
      if (res.ok) {
        setActionFeedback("📩 SMS/Push notification sent to backup responders.");
        fetchAlerts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fake emergency trigger (B1 test button)
  const triggerFakeEmergency = async () => {
    setIsTriggering(true);
    setActionFeedback("🚨 Triggering fake emergency payload...");
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patient_name: "Grandma (Anita Rao)",
          event_type: "FALL_DETECTED",
          urgency: "HIGH",
          risk_score: 95,
          vitals: {
            heart_rate: 128,
            spo2: 89,
            activity: "FALL",
            location_label: "Home — Living Room",
          },
          location: {
            lat: 12.9716,
            lng: 77.5946,
            accuracy_m: 15,
            label: "Home — Living Room",
          },
          voice_response: "NO_RESPONSE",
          response_state: "NO_RESPONSE",
        }),
      });
      if (res.ok) {
        setActionFeedback("🚨 Fake emergency triggered! Advancing lifecycle...");
        fetchAlerts();
      }
    } catch (err) {
      console.error("Failed to trigger fake emergency:", err);
    } finally {
      setIsTriggering(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ALERT_CREATED":
      case "LOCAL":
        return "bg-blue-500/10 text-blue-700 border-blue-200 dark:text-blue-400";
      case "DELIVERY_PENDING":
      case "RELAYING":
        return "bg-amber-500/10 text-amber-700 border-amber-200 dark:text-amber-400";
      case "RELAYING/UPLOADING":
      case "GATEWAY_RECEIVED":
        return "bg-sky-500/10 text-sky-700 border-sky-200 dark:text-sky-400";
      case "BACKEND_RECEIVED":
        return "bg-purple-500/10 text-purple-700 border-purple-200 dark:text-purple-400";
      case "CAREGIVER_NOTIFIED":
        return "bg-destructive/15 text-destructive border-destructive/30 animate-pulse font-bold";
      case "WAITING_FOR_CONNECTIVITY":
        return "bg-amber-600/15 text-amber-700 border-amber-400 dark:text-amber-300 font-bold animate-pulse";
      case "ACKNOWLEDGED":
        return "bg-emerald-500/10 text-emerald-700 border-emerald-200 dark:text-emerald-400 font-semibold";
      case "RESOLVED":
        return "bg-muted text-muted-foreground border-border";
      default:
        return "bg-secondary text-secondary-foreground border-border";
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Dev Trigger */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">
              Live Escalation Hub (Polling 1.5s)
            </p>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Caregiver Dashboard</h1>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/dev"
            className="inline-flex items-center justify-center rounded-xl bg-secondary border border-border px-3.5 py-2.5 text-xs font-semibold text-foreground hover:bg-secondary/80"
          >
            Dev Panel
          </a>
          <button
            onClick={triggerFakeEmergency}
            disabled={isTriggering}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-2.5 text-xs font-bold text-destructive-foreground shadow-sm transition hover:opacity-90 active:scale-95 disabled:opacity-50"
          >
            <Sparkles className="size-4" />
            {isTriggering ? "Triggering..." : "🚨 Trigger Fake Emergency (B1 Test)"}
          </button>
        </div>
      </div>

      {/* Action Toast / Feedback Banner */}
      {actionFeedback && (
        <div className="flex items-center justify-between rounded-xl bg-primary/10 border border-primary/20 px-4 py-2.5 text-xs font-medium text-primary transition-all">
          <span>{actionFeedback}</span>
          <button
            onClick={() => setActionFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-border/70 bg-card p-12 text-center text-muted-foreground">
          <Clock className="mx-auto size-8 animate-spin text-primary" />
          <p className="mt-3 text-sm font-medium">Connecting to emergency stream...</p>
        </div>
      ) : isCurrentlyActive ? (
        <div className="space-y-6">
          {/* Waiting for Connectivity Warning Banner (CLAUDE.md §6b honesty rule) */}
          {isWaitingForConnectivity && (
            <div className="rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200 flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300">
                <WifiOff className="size-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <AlertOctagon className="size-4 text-amber-600" />
                  Waiting for connectivity — Relay 2 Unavailable
                </h3>
                <p className="mt-1 text-xs opacity-90">
                  Internet is offline and the multi-hop BLE mesh route is blocked at Relay 2. The
                  emergency packet remains safely stored in the local outbox on the patient device
                  and will auto-forward when a mesh peer or gateway comes into range.
                </p>
              </div>
            </div>
          )}

          {/* Active Emergency Card */}
          <div className="overflow-hidden rounded-3xl border-2 border-destructive/40 bg-card shadow-[var(--shadow-lift)]">
            <div className="bg-destructive px-6 py-4 text-destructive-foreground flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-destructive-foreground/20">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h2 className="text-lg font-bold">🔴 Active Emergency Alert</h2>
                  <p className="text-xs opacity-90">
                    ID: {activeAlert.alert_id}{" "}
                    {activeAlert.delivery_mode ? `• Mode: ${activeAlert.delivery_mode}` : ""}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider bg-background text-foreground`}
              >
                Status: {activeAlert.status}
              </span>
            </div>

            <div className="p-6 space-y-6">
              {/* Primary Vitals & Event Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-secondary/60 p-3.5">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Patient
                  </p>
                  <p className="mt-1 text-base font-bold text-foreground">
                    {activeAlert.patient_name ?? activeAlert.user_id}
                  </p>
                </div>

                <div className="rounded-2xl bg-secondary/60 p-3.5">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase">Event</p>
                  <p className="mt-1 text-base font-bold text-destructive">
                    {activeAlert.event_type}
                  </p>
                </div>

                <div className="rounded-2xl bg-secondary/60 p-3.5">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Response
                  </p>
                  <p className="mt-1 text-base font-bold text-amber-600 dark:text-amber-400">
                    {activeAlert.response_state ?? activeAlert.voice_response ?? "NO_RESPONSE"}
                  </p>
                </div>

                <div className="rounded-2xl bg-secondary/60 p-3.5">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Risk Score
                  </p>
                  <p className="mt-1 text-base font-bold text-destructive">
                    {activeAlert.risk_score} / 100
                  </p>
                </div>
              </div>

              {/* Secondary Details: Location, HR, SpO2 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <MapPin className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">
                      Location
                    </p>
                    <p className="text-xs font-semibold truncate">
                      {activeAlert.location?.label ??
                        `${activeAlert.location?.lat}, ${activeAlert.location?.lng}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                    <Heart className="size-4" />
                  </span>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">
                      Heart Rate
                    </p>
                    <p className="text-xs font-semibold">
                      {activeAlert.vitals?.heart_rate
                        ? `${activeAlert.vitals.heart_rate} BPM`
                        : "124 BPM"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600">
                    <Activity className="size-4" />
                  </span>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">
                      SpO₂ Oxygen
                    </p>
                    <p className="text-xs font-semibold">
                      {activeAlert.vitals?.spo2 ? `${activeAlert.vitals.spo2}%` : "89%"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Delivery Path Checklist (§7) */}
              <div className="rounded-2xl bg-secondary/40 border border-border p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                    <Radio className="size-3.5 text-primary" /> Delivery Path Checklist (§7)
                  </h3>
                  {activeAlert.delivery_mode && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary border border-border">
                      Transport: {activeAlert.delivery_mode}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  {(
                    activeAlert.delivery_path ?? [
                      { node: "Patient Device", status: "success" },
                      { node: "Relay 1", status: "pending" },
                      { node: "Relay 2", status: "pending" },
                      { node: "Gateway", status: "pending" },
                      { node: "Backend", status: "pending" },
                      { node: "Caregiver Notification", status: "pending" },
                    ]
                  ).map((node) => {
                    const isSuccess = node.status === "success";
                    const isSkipped = node.status === "skipped";
                    const isPending = node.status === "pending";
                    return (
                      <div
                        key={node.node}
                        className={`flex flex-col justify-between rounded-xl p-2.5 border text-xs ${
                          isSuccess
                            ? "bg-emerald-500/10 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold"
                            : isSkipped
                              ? "bg-muted border-border text-muted-foreground"
                              : isPending
                                ? "bg-amber-500/10 border-amber-300 text-amber-800 dark:text-amber-300"
                                : "bg-destructive/15 border-destructive text-destructive font-bold"
                        }`}
                      >
                        <span className="truncate">{node.node}</span>
                        <span className="mt-1 text-[10px] flex items-center gap-1">
                          {isSuccess && <CheckCircle2 className="size-3" />}
                          {isSuccess
                            ? "Delivered ✓"
                            : isSkipped
                              ? "Direct"
                              : isPending
                                ? (node.detail ?? "Waiting...")
                                : "✕ Unavailable"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons: CALL PATIENT, CONTACT CAREGIVER, ACKNOWLEDGE, RESOLVE */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <button
                  onClick={() => handleCall(activeAlert.alert_id)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border px-4 py-3 text-xs font-bold transition active:scale-95"
                >
                  <PhoneCall className="size-4 text-primary" />
                  CALL PATIENT
                </button>

                <button
                  onClick={() => handleContactCaregiver(activeAlert.alert_id)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border px-4 py-3 text-xs font-bold transition active:scale-95"
                >
                  <Send className="size-4 text-sky-600" />
                  CONTACT CAREGIVER
                </button>

                <button
                  onClick={() => handleAcknowledge(activeAlert.alert_id)}
                  disabled={activeAlert.status === "ACKNOWLEDGED"}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-3 text-xs font-bold transition active:scale-95 disabled:opacity-50"
                >
                  <UserCheck className="size-4" />
                  {activeAlert.status === "ACKNOWLEDGED" ? "ACKNOWLEDGED ✓" : "ACKNOWLEDGE"}
                </button>

                <button
                  onClick={() => handleResolve(activeAlert.alert_id)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 text-xs font-bold transition active:scale-95"
                >
                  <CheckCircle2 className="size-4" />
                  RESOLVE
                </button>
              </div>
            </div>
          </div>

          {/* Append-Only Lifecycle Timeline */}
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 mb-4">
              <History className="size-4 text-primary" /> Audit Timeline (State Transitions &amp;
              Actions)
            </h3>
            <div className="relative border-l-2 border-primary/30 ml-3 space-y-4 pl-5">
              {activeAlert.timeline.map((entry, idx) => (
                <div key={`${entry.status}-${idx}`} className="relative">
                  <span className="absolute -left-[27px] top-1 flex size-3.5 rounded-full bg-primary ring-4 ring-background" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStatusBadge(entry.status)}`}
                    >
                      {entry.status}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {entry.note && (
                    <p className="mt-1 text-xs text-foreground/90 font-medium">{entry.note}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="space-y-6">
          <div className="rounded-3xl border border-border bg-card p-10 text-center shadow-sm">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
              <Shield className="size-8" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-foreground">
              All Patients Safe &amp; Monitored
            </h2>
            <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
              No active unresolved emergency alerts. Guardian is continuously monitoring vital
              telemetry and motion data.
            </p>
            <button
              onClick={triggerFakeEmergency}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-destructive px-5 py-2.5 text-xs font-bold text-destructive-foreground transition hover:opacity-90"
            >
              <Sparkles className="size-4" /> Trigger Simulated Emergency to Test Dashboard
            </button>
          </div>

          {/* Historical alerts if any */}
          {alerts.length > 0 && (
            <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2 mb-3">
                <History className="size-4 text-muted-foreground" /> Resolved Alert Archive (
                {alerts.length})
              </h3>
              <div className="divide-y divide-border">
                {alerts.map((a) => (
                  <div key={a.alert_id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold">
                        {a.patient_name} — {a.event_type}
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        Resolved by: {a.resolution?.responder_id ?? "Caregiver"} •{" "}
                        {a.resolution?.resolution_note ?? "Resolved"}
                      </p>
                    </div>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
                      RESOLVED
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
