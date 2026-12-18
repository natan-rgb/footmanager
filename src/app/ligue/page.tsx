import { PageHierarchy } from "@/components/PageHierarchy";
import { TeamStandings } from "@/components/TeamStandings";

export default function LiguePage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Ligue"
        lead="Classement de ta poule et équipes."
      />
      <TeamStandings />
    </div>
  );
}
