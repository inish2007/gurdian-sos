import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Baby, ShieldCheck, Bell, ChevronRight } from "lucide-react";
import { useGuardian } from "@/lib/guardian";
import { RiskPanel } from "@/components/RiskPanel";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Guardian — Elderly & Pregnancy Safety" },
      {
        name: "description",
        content:
          "Choose Elderly Care or Pregnancy Care. AI Guardian watches vitals, detects risk and escalates when there's no response.",
      },
      { property: "og:title", content: "AI Guardian — Elderly & Pregnancy Safety" },
      {
        property: "og:description",
        content:
          "Choose Elderly Care or Pregnancy Care. AI Guardian watches vitals, detects risk and escalates when there's no response.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const { setMode, lastEvent } = useGuardian();

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-primary px-6 py-9 text-primary-foreground shadow-[var(--shadow-lift)]">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary-foreground/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest">
          <ShieldCheck className="size-3.5" /> Guardian active
        </span>
        <h1 className="mt-4 text-3xl font-bold text-primary-foreground sm:text-4xl">AI Guardian</h1>
        <p className="mt-1 text-sm text-primary-foreground/80">
          Smart Emergency &amp; Health Assistance
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/elderly"
          onClick={() => setMode("elderly")}
          className="card-soft group flex flex-col gap-3 p-5 transition hover:shadow-[var(--shadow-lift)]"
        >
          <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-primary">
            <Activity className="size-5" />
          </span>
          <h2 className="text-lg font-semibold">Elderly Care</h2>
          <p className="text-sm text-muted-foreground">
            Monitor activity • Detect falls • Emergency alerts
          </p>
          <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary">
            Open mode <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          to="/pregnancy"
          onClick={() => setMode("pregnancy")}
          className="card-soft group flex flex-col gap-3 p-5 transition hover:shadow-[var(--shadow-lift)]"
        >
          <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-primary">
            <Baby className="size-5" />
          </span>
          <h2 className="text-lg font-semibold">Pregnancy Care</h2>
          <p className="text-sm text-muted-foreground">
            Monitor symptoms • Health records • SOS assistance
          </p>
          <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary">
            Open mode <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>

      <RiskPanel />

      <section className="card-soft flex items-start gap-3 p-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
          <Bell className="size-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold">No-Response Detection</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            When something looks wrong, Guardian asks if you're okay. Silence is treated as an
            emergency and your caregiver is contacted automatically.
          </p>
          {lastEvent && (
            <p className="mt-2 text-xs font-medium text-brown-light">Last event: {lastEvent}</p>
          )}
        </div>
      </section>
    </div>
  );
}
