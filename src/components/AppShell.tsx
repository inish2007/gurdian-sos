import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Home, HeartPulse, ShieldAlert, User, Baby } from "lucide-react";
import { useGuardian, riskMeta } from "@/lib/guardian";

const nav = [
  { to: "/", label: "Home", icon: Home },
  { to: "/elderly", label: "Elderly", icon: Activity },
  { to: "/pregnancy", label: "Pregnancy", icon: Baby },
  { to: "/emergency", label: "Emergency", icon: ShieldAlert },
  { to: "/caregiver", label: "Caregiver", icon: HeartPulse },
  { to: "/profile", label: "Profile", icon: User },
];

export function CheckInPrompt() {
  const { awaitingResponse, responseCountdown, confirmOkay, escalate } = useGuardian();
  if (!awaitingResponse) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-primary/40 p-4 backdrop-blur-sm sm:items-center">
      <div className="card-soft w-full max-w-md p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">
          No-response detection
        </p>
        <h2 className="mt-2 text-2xl font-semibold">Are you okay?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          If we don't hear from you in {responseCountdown}s, your caregiver will be alerted
          automatically.
        </p>
        <div className="mx-auto mt-4 h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-primary transition-all duration-1000 ease-linear"
            style={{ width: `${(responseCountdown / 20) * 100}%` }}
          />
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            onClick={confirmOkay}
            className="flex-1 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            I'm okay
          </button>
          <button
            onClick={escalate}
            className="flex-1 rounded-xl bg-destructive px-4 py-3 text-sm font-semibold text-destructive-foreground transition hover:opacity-90"
          >
            I need help
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { risk } = useGuardian();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const meta = riskMeta[risk];

  return (
    <div className="min-h-screen pb-24">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <HeartPulse className="size-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-brown">AI Guardian</span>
              <span className="block text-[11px] text-muted-foreground">
                Smart Emergency &amp; Health Assistance
              </span>
            </span>
          </Link>
          <span
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${meta.chip}`}
          >
            <span className={`size-2 rounded-full ${meta.dot}`} />
            {meta.label}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-7">{children}</main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border/70 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl">
          {nav.map((n) => {
            const active = path === n.to;
            const Icon = n.icon;
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex flex-1 flex-col items-center gap-1 py-3 text-[11px] font-medium transition ${
                  active ? "text-primary" : "text-muted-foreground hover:text-brown"
                }`}
              >
                <Icon className="size-5" />
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <CheckInPrompt />
    </div>
  );
}
