import { PageHierarchy } from "@/components/PageHierarchy";
import { SeasonReview } from "@/components/SeasonReview";

export default function BilanPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Bilan de saison"
        lead="Résultats, buteurs, temps de jeu — prêt à partager."
        backHref="/equipe"
        backLabel="Club"
      />
      <SeasonReview />
    </div>
  );
}
