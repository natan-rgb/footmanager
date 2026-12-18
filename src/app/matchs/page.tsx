import Link from "next/link";
import { MatchesList } from "@/components/MatchesList";
import { PageHierarchy } from "@/components/PageHierarchy";

export default function MatchsPage() {
  return (
    <div className="page-shell">
      <PageHierarchy
        title="Matchs"
        lead="À jouer, joués, ou crée-en un nouveau."
        action={
          <Link href="/matchs/nouveau" className="btn-primary min-h-12 px-4">
            Nouveau match
          </Link>
        }
      />
      <MatchesList />
    </div>
  );
}
