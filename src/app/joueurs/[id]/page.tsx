import Link from "next/link";
import { Suspense } from "react";
import { PlayerProfileEditor } from "@/components/PlayerProfileEditor";

async function PlayerProfileSection({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PlayerProfileEditor playerId={id} />;
}

export default function JoueurFichePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="page-shell !gap-2 sm:!gap-5">
      <header className="page-header !gap-1 sm:!gap-1.5">
        <Link
          href="/joueurs"
          className="tap-scale inline-flex min-h-10 w-fit items-center text-sm font-medium text-[var(--turf-bright)]"
        >
          ← Effectif
        </Link>
        <h1 className="page-title !text-[clamp(1.35rem,5vw,2.4rem)]">
          Fiche joueur
        </h1>
        <p className="page-lead hidden !text-[0.85rem] !leading-snug sm:block">
          Identité, parents, notes médicales et points à travailler.
        </p>
      </header>
      <Suspense
        fallback={<p className="text-[var(--mist)]">Chargement de la fiche…</p>}
      >
        <PlayerProfileSection params={params} />
      </Suspense>
    </div>
  );
}
