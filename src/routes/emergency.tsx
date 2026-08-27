import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, PhoneCall, ShieldCheck, Users } from "lucide-react";
import { useGuardian } from "@/lib/guardian";
import { RiskPanel } from "@/components/RiskPanel";

export const Route = createFileRoute("/emergency")({
  head: () => ({
    meta: [
      { title: "Emergency Status — AI Guardian" },
      {
        name: "description",
        content:
          "Live emergency status with a cancel countdown, caregiver notification log and one-tap SOS calling.",
      },
      { property: "og:title", content: "Emergency Status — AI Guardian" },
      {
        property: "og:description",
        content: "Cancel countdown, caregiver alerts and SOS call in one screen.",
      },
    ],
  }),
  component: EmergencyStatus,
});

function EmergencyStatus() {
  const { alertActive, countdown, cancelAlert, triggerAlert, profile, risk } = useGuardian();
  const notified = countdown <= 0;

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">Status</p>
        <h1 className="text-2xl font-semibold">Emergency</h1>
      </header>

      {alertActive ? (
        <section className="rounded-3xl bg-destructive p-6 text-destructive-foreground shadow-[var(--shadow-lift)]">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest">
            <AlertTriangle className="size-3.5" /> Alert active
          </span>
          <h2 className="mt-3 text-2xl font-bold text-destructive-foreground">
            Possible emergency detected
          </h2>
          {notified ? (
            <p className="mt-2 text-sm text-destructive-foreground/90">
              Family, caregiver and physician have been notified with your live location.
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm text-destructive-foreground/90">
                Notifying your emergency contacts in
              </p>
              <p className="mt-1 text-6xl font-bold tabular-nums text-destructive-foreground">
                {countdown}
              </p>
            </>
          )}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              onClick={cancelAlert}
              className="flex-1 rounded-xl bg-background px-4 py-3 text-sm font-semibold text-brown transition hover:opacity-90"
            >
              I'm safe — cancel
            </button>
            <a
              href={`tel:${profile.contacts[0]?.phone.replace(/\s/g, "")}`}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-destructive-foreground/40 px-4 py-3 text-sm font-semibold text-destructive-foreground"
            >
              <PhoneCall className="size-4" /> SOS call
            </a>
          </div>
        </section>
      ) : (
        <section className="card-soft flex items-start gap-3 p-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold">No active emergency</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Current risk level: {risk}. Guardian is monitoring continuously.
            </p>
            <button
              onClick={() => triggerAlert(["Manual emergency triggered from the status screen"])}
              className="mt-4 rounded-xl bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground transition hover:opacity-90"
            >
              Trigger emergency
            </button>
          </div>
        </section>
      )}

      <section className="card-soft p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Users className="size-4 text-primary" /> Notification chain
        </h2>
        <ul className="mt-3 space-y-2">
          {profile.contacts.map((c, i) => (
            <li
              key={c.phone}
              className="flex items-center justify-between rounded-xl bg-secondary px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.relation} • {c.phone}
                </p>
              </div>
              <span className="text-xs font-semibold text-brown-light">
                {alertActive && notified
                  ? "Notified"
                  : alertActive
                    ? `Step ${i + 1}`
                    : "Standby"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <RiskPanel />
    </div>
  );
}
