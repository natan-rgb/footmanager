import Link from "next/link";
import type { ReactNode } from "react";

type PageHierarchyProps = {
  title: string;
  lead?: string;
  action?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleClassName?: string;
};

/**
 * Hiérarchie fixe (essai UX) : titre → action primaire → contenu.
 * Facile à retirer : remplacer par un <header className="page-header"> classique.
 */
export function PageHierarchy({
  title,
  lead,
  action,
  backHref,
  backLabel = "Retour",
  titleClassName,
}: PageHierarchyProps) {
  return (
    <header className="page-header page-hierarchy !max-w-none">
      {backHref ? (
        <Link
          href={backHref}
          className="w-fit text-sm font-medium text-[var(--turf-bright)]"
        >
          ← {backLabel}
        </Link>
      ) : null}
      <div className="page-hierarchy-row">
        <div className="min-w-0 space-y-1.5">
          <h1 className={`page-title ${titleClassName ?? ""}`.trim()}>{title}</h1>
          {lead ? <p className="page-lead !max-w-xl">{lead}</p> : null}
        </div>
        {action ? (
          <div className="page-hierarchy-action shrink-0">{action}</div>
        ) : null}
      </div>
    </header>
  );
}
