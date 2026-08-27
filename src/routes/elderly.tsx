import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { PersonStanding, PhoneCall } from "lucide-react";
import { useGuardian } from "@/lib/guardian";
import { RiskPanel } from "@/components/RiskPanel";
import { VitalsPanel } from "@/components/VitalsPanel";

export const Route = createFileRoute("/elderly")({
  head: () => ({
    meta: [
      { title: "Elderly Mode — AI Guardian" },
      {
        name: "description",
        content:
          "Elderly mode tracks activity, heart rate and inactivity, detects falls and escalates when there is no response.",
      },
      { property: "og:title", content: "Elderly Mode — AI Guardian" },
      {
        property: "og:description",
        content: "Fall detection, activity monitoring and automatic caregiver alerts.",
      },
    ],
  }),
  component: ElderlyMode,
});

function ElderlyMode() {
  const { setMode, simulateFall, triggerAlert, vitals } = useGuardian();
  const navigate = useNavigate();

  useEffect(() => setMode("elderly"), [setMode]);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">Mode</p>
        <h1 className="text-2xl font-semibold">Elderly Care</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitoring Anita Rao • inactivity {vitals.inactiveMinutes} intervals
        </p>
      </header>

      <VitalsPanel />
      <RiskPanel />

      <section className="card-soft p-5">
        <h2 className="text-base font-semibold">Simulate an event</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Prototype controls to demonstrate the detection flow.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            onClick={simulateFall}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            <PersonStanding className="size-4" /> Simulate fall
          </button>
          <button
            onClick={() => {
              triggerAlert(["SOS pressed manually by the user"]);
              navigate({ to: "/emergency" });
            }}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-3 text-sm font-semibold text-destructive-foreground transition hover:opacity-90"
          >
            <PhoneCall className="size-4" /> SOS now
          </button>
        </div>
      </section>
    </div>
  );
}
