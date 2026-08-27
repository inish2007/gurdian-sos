import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import {
  Wifi,
  WifiOff,
  Radio,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertOctagon,
  Layers,
  Activity,
  ArrowRight,
} from "lucide-react";
import type { DevConfig } from "@/lib/devConfig";
import type { Alert } from "@/lib/store";

export const Route = createFileRoute("/dev")({
  head: () => ({
    meta: [
      { title: "Dev & Simulation Control — AI Guardian" },
      {
        name: "description",
        content:
          "Developer simulation panel for toggling offline mesh transports, relays, and demo reset.",
      },
    ],
  }),
  component: DevPanel,
});

export function DevPanel() {
  const [config, setConfig] = useState<DevConfig>({
    internetAvailable: true,
    noRelayAvailable: false,
  });
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchStatus = useCallback(async () => {
    try {
      const [configRes, alertsRes] = await Promise.all([
        fetch("/api/dev/config"),
        fetch("/api/alerts"),
      ]);
      if (configRes.ok) {
        setConfig((await configRes.json()) as DevConfig);
      }
      if (alertsRes.ok) {
        setAlerts((await alertsRes.json()) as Alert[]);
      }
    } catch {
      try {
        const { getDevConfig } = await import("@/lib/devConfig");
        const { store } = await import("@/lib/store");
        setConfig(getDevConfig());
        setAlerts(store.getAllAlerts());
      } catch (err) {
        console.error("Failed to load dev status:", err);
      }
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 1500);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const updateConfig = async (newConfig: Partial<DevConfig>) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/dev/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newConfig),
      });
      if (res.ok) {
        const data = (await res.json()) as DevConfig;
        setConfig(data);
        setFeedback(`✓ Dev configuration updated.`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
      fetchStatus();
    }
  };

  const handleResetDemo = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/dev/reset", { method: "POST" });
      if (res.ok) {
        setFeedback("🧹 Demo reset: Store cleared, timers cancelled, toggles reset.");
        fetchStatus();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTriggerEmergency = async () => {
    setIsLoading(true);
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
        setFeedback("🚨 Emergency triggered! Watch delivery route progression below.");
        fetchStatus();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="flex size-2.5 rounded-full bg-primary" />
          <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">
            Simulation Control Panel (CLAUDE.md §7 &amp; §10)
          </p>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Developer Test Center</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Configure offline transport conditions and observe deterministic multi-hop mesh routing.
        </p>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div className="flex items-center justify-between rounded-xl bg-primary/10 border border-primary/20 px-4 py-2.5 text-xs font-medium text-primary">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            ✕
          </button>
        </div>
      )}

      {/* Control Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Toggle 1: Internet ON/OFF */}
        <div
          className={`rounded-3xl border p-5 transition-all ${
            config.internetAvailable
              ? "bg-card border-border"
              : "bg-amber-500/5 border-amber-300 dark:border-amber-900"
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span
                className={`flex size-10 items-center justify-center rounded-2xl ${
                  config.internetAvailable
                    ? "bg-primary/10 text-primary"
                    : "bg-amber-500/20 text-amber-600"
                }`}
              >
                {config.internetAvailable ? (
                  <Wifi className="size-5" />
                ) : (
                  <WifiOff className="size-5" />
                )}
              </span>
              <div>
                <h2 className="text-sm font-bold text-foreground">Internet Connectivity</h2>
                <p className="text-xs text-muted-foreground">
                  {config.internetAvailable
                    ? "Direct Internet Uplink (Happy Path)"
                    : "OFFLINE: Fallback to BLE Mesh Transport"}
                </p>
              </div>
            </div>

            <button
              onClick={() => updateConfig({ internetAvailable: !config.internetAvailable })}
              disabled={isLoading}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                config.internetAvailable
                  ? "bg-primary text-primary-foreground hover:opacity-90"
                  : "bg-amber-600 text-white hover:bg-amber-700"
              }`}
            >
              {config.internetAvailable ? "Internet: ON" : "Internet: OFF"}
            </button>
          </div>

          <div className="mt-4 rounded-2xl bg-secondary/50 p-3 text-[11px] text-muted-foreground flex items-center gap-2">
            <Layers className="size-3.5 shrink-0 text-primary" />
            <span>
              {config.internetAvailable
                ? "Route: Patient Device → Internet Uplink → Gateway → Backend → Caregiver Notified (~2.8s)"
                : "Route: Patient Device → BLE Relay 1 → BLE Relay 2 → Gateway → Backend → Caregiver (~4.6s)"}
            </span>
          </div>
        </div>

        {/* Toggle 2: No Relay Available */}
        <div
          className={`rounded-3xl border p-5 transition-all ${
            config.noRelayAvailable
              ? "bg-destructive/5 border-destructive/40"
              : "bg-card border-border"
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span
                className={`flex size-10 items-center justify-center rounded-2xl ${
                  config.noRelayAvailable
                    ? "bg-destructive/20 text-destructive"
                    : "bg-secondary text-foreground"
                }`}
              >
                {config.noRelayAvailable ? (
                  <AlertOctagon className="size-5" />
                ) : (
                  <Radio className="size-5" />
                )}
              </span>
              <div>
                <h2 className="text-sm font-bold text-foreground">No Relay Available</h2>
                <p className="text-xs text-muted-foreground">
                  {config.noRelayAvailable
                    ? "Simulates Relay 2 failure / No route found"
                    : "Normal Relay Mesh Available"}
                </p>
              </div>
            </div>

            <button
              onClick={() => updateConfig({ noRelayAvailable: !config.noRelayAvailable })}
              disabled={isLoading}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                config.noRelayAvailable
                  ? "bg-destructive text-destructive-foreground hover:opacity-90"
                  : "bg-secondary text-foreground border border-border hover:bg-secondary/80"
              }`}
            >
              {config.noRelayAvailable ? "No Relay: ON ✕" : "Relays OK ✓"}
            </button>
          </div>

          <div className="mt-4 rounded-2xl bg-secondary/50 p-3 text-[11px] text-muted-foreground flex items-center gap-2">
            <Layers className="size-3.5 shrink-0 text-destructive" />
            <span>
              {config.noRelayAvailable
                ? "Honesty Rule (§6b): Halts at Relay 2 ✕. Shows 'Waiting for connectivity'. Never fakes delivery."
                : "All relays available for full store-and-forward mesh propagation."}
            </span>
          </div>
        </div>
      </div>

      {/* Global Actions: Trigger Test & Reset Demo */}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={handleTriggerEmergency}
          disabled={isLoading}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-destructive px-5 py-3.5 text-xs font-bold text-destructive-foreground shadow-sm transition hover:opacity-90 active:scale-95 disabled:opacity-50"
        >
          <Sparkles className="size-4" />
          🚨 Trigger Fake Emergency (
          {config.internetAvailable
            ? "Internet Path"
            : config.noRelayAvailable
              ? "Mesh Failure Path"
              : "Mesh Multi-Hop Path"}
          )
        </button>

        <button
          onClick={handleResetDemo}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-secondary border border-border hover:bg-secondary/80 text-foreground px-5 py-3.5 text-xs font-bold transition active:scale-95 disabled:opacity-50"
        >
          <RotateCcw className="size-4" />
          Reset Demo
        </button>
      </div>

      {/* Live Active Alert Inspector */}
      {alerts.length > 0 && (
        <div className="rounded-3xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Activity className="size-4 text-primary" /> Active Alert Inspector (
              {alerts[0]?.alert_id})
            </h3>
            <span className="rounded-full bg-primary/10 border border-primary/20 px-3 py-0.5 text-xs font-bold text-primary">
              Status: {alerts[0]?.status}
            </span>
          </div>

          {/* Delivery Nodes Live Checklist */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(alerts[0]?.delivery_path ?? []).map((node) => {
              const isSuccess = node.status === "success";
              const isSkipped = node.status === "skipped";
              const isPending = node.status === "pending";
              return (
                <div
                  key={node.node}
                  className={`rounded-xl p-2.5 border text-xs flex flex-col justify-between ${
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
                  <span className="mt-1 text-[10px]">
                    {isSuccess
                      ? "✓ Delivered"
                      : isSkipped
                        ? "— Direct"
                        : isPending
                          ? "⏳ Pending"
                          : "✕ Failed"}
                  </span>
                </div>
              );
            })}
          </div>

          {alerts[0]?.delivery_status_summary && (
            <p className="text-xs font-medium text-muted-foreground bg-secondary/40 rounded-xl p-2.5">
              📌 {alerts[0]?.delivery_status_summary}
            </p>
          )}

          {/* Link to Caregiver */}
          <div className="pt-2">
            <a
              href="/caregiver"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
            >
              Open Caregiver Dashboard <ArrowRight className="size-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
