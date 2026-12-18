import { PageHierarchy } from "@/components/PageHierarchy";
import { SeasonTasks } from "@/components/SeasonTasks";

export default function ObjectifsPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Objectifs de saison"
        lead="Liste à cocher au fur et à mesure."
        backHref="/equipe"
        backLabel="Club"
      />
      <SeasonTasks />
    </div>
  );
}
