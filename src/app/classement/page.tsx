import { Suspense } from "react";
import { PageHierarchy } from "@/components/PageHierarchy";
import { ScorersRanking } from "@/components/ScorersRanking";

export default function ClassementPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Buteurs & passes"
        lead="Classement des buteurs et passeurs."
      />
      <Suspense
        fallback={
          <p className="text-sm text-[var(--mist)]">Chargement du classement…</p>
        }
      >
        <ScorersRanking />
      </Suspense>
    </div>
  );
}
