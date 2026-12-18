import Link from "next/link";
import { AutoBackup } from "@/components/AutoBackup";
import { PageHierarchy } from "@/components/PageHierarchy";
import { TeamNameForm } from "@/components/TeamNameForm";

const clubLinks = [
  {
    href: "/photos",
    title: "Photos",
    detail: "Album d’équipe et partage",
  },
  {
    href: "/objectifs",
    title: "Objectifs",
    detail: "Objectifs de saison",
  },
  {
    href: "/bilan",
    title: "Bilan",
    detail: "Saison, minutes, stats",
  },
] as const;

export default function EquipePage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Club"
        lead="Identité, photos, objectifs et bilan — au même endroit."
      />

      <div className="space-y-6 sm:space-y-8">
        <section className="space-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
            Espaces club
          </p>
          <ul className="grid gap-2.5 md:grid-cols-3">
            {clubLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="surface-card flex h-full items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{link.title}</p>
                    <p className="text-sm text-[var(--mist)]">{link.detail}</p>
                  </div>
                  <span className="shrink-0 text-[var(--turf-bright)]">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
            Identité
          </p>
          <TeamNameForm />
        </section>

        <AutoBackup />
      </div>
    </div>
  );
}
