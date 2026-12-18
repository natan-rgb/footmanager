import { PageHierarchy } from "@/components/PageHierarchy";
import { ScorersRanking } from "@/components/ScorersRanking";

export default function ClassementPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Buteurs & passes"
        lead="Classement des buteurs et passeurs."
      />
      <ScorersRanking />
    </div>
  );
}
