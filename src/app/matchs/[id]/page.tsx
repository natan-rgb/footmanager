import Link from "next/link";
import { Suspense } from "react";
import { MatchSheetManager } from "@/components/MatchSheetManager";

async function MatchSheetSection({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MatchSheetManager matchId={id} />;
}

export default function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="page-shell !gap-3 sm:!gap-[var(--space-page)]">
      <header className="page-header">
        <Link
          href="/matchs"
          className="w-fit text-sm font-medium text-[var(--turf-bright)] transition hover:underline"
        >
          ← Tous les matchs
        </Link>
        <h1 className="page-title !text-[1.85rem] sm:!text-[clamp(1.65rem,6.2vw,3.1rem)]">
          Feuille de match
        </h1>
        <p className="page-lead">
          Compo, convocs, checklist et résultat.
        </p>
      </header>
      <Suspense
        fallback={
          <p className="text-[var(--mist)]">
            Chargement de la feuille de match…
          </p>
        }
      >
        <MatchSheetSection params={params} />
      </Suspense>
    </div>
  );
}
