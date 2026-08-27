import { createFileRoute } from "@tanstack/react-router";
import { ClipboardList, Droplet, Pill, Phone, StickyNote } from "lucide-react";
import { useGuardian } from "@/lib/guardian";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Health Profile — AI Guardian" },
      {
        name: "description",
        content:
          "Basic medical information, important conditions, medications and emergency contacts used during an alert.",
      },
      { property: "og:title", content: "Health Profile — AI Guardian" },
      {
        property: "og:description",
        content: "Medical record and emergency contacts shared with responders.",
      },
    ],
  }),
  component: ProfileScreen,
});

function ProfileScreen() {
  const { profile } = useGuardian();

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">Record</p>
        <h1 className="text-2xl font-semibold">Health &amp; Profile</h1>
      </header>

      <section className="card-soft flex items-center gap-4 p-5">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground">
          {profile.name.charAt(0)}
        </span>
        <div>
          <p className="text-lg font-semibold text-brown">{profile.name}</p>
          <p className="text-sm text-muted-foreground">
            {profile.age} years • Blood group {profile.bloodGroup}
          </p>
        </div>
        <Droplet className="ml-auto size-5 text-primary" />
      </section>

      <section className="card-soft p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ClipboardList className="size-4 text-primary" /> Important conditions
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {profile.conditions.map((c) => (
            <span key={c} className="rounded-full bg-secondary px-3 py-1.5 text-sm font-medium">
              {c}
            </span>
          ))}
        </div>
      </section>

      <section className="card-soft p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Pill className="size-4 text-primary" /> Medications
        </h2>
        <ul className="mt-3 space-y-2">
          {profile.medications.map((m) => (
            <li key={m} className="rounded-xl bg-secondary px-4 py-3 text-sm">
              {m}
            </li>
          ))}
        </ul>
      </section>

      <section className="card-soft p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Phone className="size-4 text-primary" /> Emergency contacts
        </h2>
        <ul className="mt-3 space-y-2">
          {profile.contacts.map((c) => (
            <li
              key={c.phone}
              className="flex items-center justify-between rounded-xl bg-secondary px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold">{c.name}</p>
                <p className="text-xs text-muted-foreground">{c.relation}</p>
              </div>
              <a
                href={`tel:${c.phone.replace(/\s/g, "")}`}
                className="text-sm font-semibold text-primary"
              >
                {c.phone}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="card-soft p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <StickyNote className="size-4 text-primary" /> Notes for responders
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{profile.notes}</p>
      </section>
    </div>
  );
}
