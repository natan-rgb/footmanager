import Link from "next/link";
import { CreateMatchForm } from "@/components/CreateMatchForm";

export default function NouveauMatchPage() {
  return (
    <div className="page-shell gap-4 sm:gap-[var(--space-page)]">
      <header className="page-header gap-1.5 sm:gap-2">
        <Link
          href="/matchs"
          className="tap-scale w-fit text-sm font-medium text-[var(--turf-bright)]"
        >
          ← Matchs
        </Link>
        <h1 className="page-title">Nouveau match</h1>
        <p className="page-lead hidden sm:block">
          Choisis un adversaire de ta poule, la date et le format. Tu composeras
          la feuille juste après.
        </p>
      </header>
      <CreateMatchForm />
    </div>
  );
}
