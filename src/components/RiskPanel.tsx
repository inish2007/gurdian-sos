import { Brain } from "lucide-react";
import { useGuardian, riskMeta } from "@/lib/guardian";

export function RiskPanel() {
  const { risk, reasons } = useGuardian();
  const meta = riskMeta[risk];
  return (
    <section className="card-soft p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Brain className="size-4 text-primary" /> AI Risk Detection
        </h2>
        <span className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${meta.chip}`}>
          <span className={`size-2 rounded-full ${meta.dot}`} />
          {meta.label}
        </span>
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-brown-light">
        Why the AI flagged this
      </p>
      <ul className="mt-2 space-y-2">
        {reasons.map((r) => (
          <li key={r} className="flex gap-2 rounded-xl bg-secondary px-3 py-2 text-sm">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
            <span>{r}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
