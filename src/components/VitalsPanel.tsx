import { Heart, Footprints, Waves, Gauge } from "lucide-react";
import { useGuardian } from "@/lib/guardian";

export function VitalsPanel() {
  const { vitals, history } = useGuardian();
  const max = Math.max(...history, 120);
  const stats = [
    { icon: Heart, label: "Heart rate", value: `${vitals.heartRate}`, unit: "bpm" },
    { icon: Waves, label: "Movement", value: `${vitals.movement}`, unit: "/100" },
    { icon: Footprints, label: "Steps today", value: vitals.steps.toLocaleString(), unit: "" },
    { icon: Gauge, label: "Blood pressure", value: vitals.bp, unit: "mmHg" },
  ];

  return (
    <section className="card-soft p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Live Monitoring</h2>
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <span className="size-2 animate-pulse rounded-full bg-primary" /> simulated live feed
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl bg-secondary p-3">
            <s.icon className="size-4 text-primary" />
            <p className="mt-2 text-xl font-semibold text-brown">
              {s.value}
              <span className="ml-1 text-[11px] font-medium text-muted-foreground">{s.unit}</span>
            </p>
            <p className="text-[11px] text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 flex h-24 items-end gap-1">
        {history.map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-t bg-primary/70 transition-all duration-500"
            style={{ height: `${(h / max) * 100}%` }}
          />
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Heart rate trend — last 24 readings</p>
    </section>
  );
}
