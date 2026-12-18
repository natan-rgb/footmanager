"use client";

import { PageHierarchy } from "@/components/PageHierarchy";

/** En-tête Effectif + CTA qui déclenche le bouton d’ajout du manager. */
export function EffectifPageHeader() {
  return (
    <PageHierarchy
      title="Effectif"
      lead="Fiches joueur, contacts, poste et notes."
      titleClassName="!text-[clamp(1.4rem,5vw,2.4rem)]"
      action={
        <button
          type="button"
          className="btn-primary min-h-12 px-4"
          onClick={() => {
            window.dispatchEvent(new Event("effectif-toggle-add"));
          }}
        >
          + Ajouter
        </button>
      }
    />
  );
}
