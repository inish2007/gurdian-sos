import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { PhoneCall } from "lucide-react";
import { useGuardian } from "@/lib/guardian";
import { RiskPanel } from "@/components/RiskPanel";
import { VitalsPanel } from "@/components/VitalsPanel";

export const Route = createFileRoute("/pregnancy")({
  head: () => ({
    meta: [
      { title: "Pregnancy Mode — AI Guardian" },
      {
        name: "description",
        content:
          "Pregnancy mode evaluates reported symptoms, monitors vitals and alerts your emergency contact if you don't respond.",
      },
      { property: "og:title", content: "Pregnancy Mode — AI Guardian" },
      {
        property: "og:description",
        content: "Symptom risk evaluation, vitals monitoring and SOS assistance during pregnancy.",
      },
    ],
  }),
  component: PregnancyMode,
});

const symptoms = [
  "Severe abdominal pain",
  "Heavy bleeding",
  "Blurred vision",
  "Reduced fetal movement",
  "Severe headache",
  "Swelling in hands & face",
];

function PregnancyMode() {
  const { setMode, reportSymptom, triggerAlert } = useGuardian();
  const navigate = useNavigate();

  useEffect(() => setMode("pregnancy"), [setMode]);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">Mode</p>
        <h1 className="text-2xl font-semibold">Pregnancy Care</h1>
        <p className="mt-1 text-sm text-muted-foreground">Week 32 • third trimester</p>
      </header>

      <section className="card-soft p-5">
        <h2 className="text-base font-semibold">Report a symptom</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The AI scores each symptom against your trimester and vitals.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {symptoms.map((s) => (
            <button
              key={s}
              onClick={() => reportSymptom(s)}
              className="rounded-xl border border-border bg-secondary px-4 py-3 text-left text-sm font-medium transition hover:border-primary/40 hover:bg-secondary/70"
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      <VitalsPanel />
      <RiskPanel />

      <button
        onClick={() => {
          triggerAlert(["SOS pressed manually by the user"]);
          navigate({ to: "/emergency" });
        }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive px-4 py-4 text-sm font-semibold text-destructive-foreground transition hover:opacity-90"
      >
        <PhoneCall className="size-4" /> SOS — request immediate assistance
      </button>
    </div>
  );
}
