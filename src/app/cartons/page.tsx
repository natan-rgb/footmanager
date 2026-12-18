import { CardsManager } from "@/components/CardsManager";
import { PageHierarchy } from "@/components/PageHierarchy";

export default function CartonsPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Cartons"
        lead="Jaunes, rouges et suspensions."
      />
      <CardsManager />
    </div>
  );
}
