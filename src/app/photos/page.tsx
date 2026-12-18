import { PageHierarchy } from "@/components/PageHierarchy";
import { TeamPhotosManager } from "@/components/TeamPhotosManager";

export default function PhotosPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Photos"
        lead="Ajoute, titre et partage tes photos."
        backHref="/equipe"
        backLabel="Club"
      />
      <TeamPhotosManager />
    </div>
  );
}
