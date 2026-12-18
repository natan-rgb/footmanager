"use client";

import { Suspense, use } from "react";
import { MatchSheetPublicView } from "@/components/MatchSheetPublicView";

function FeuillePartageContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <MatchSheetPublicView token={token} />;
}

export default function FeuillePartagePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-6 text-center text-sm text-[var(--mist)]">
          Chargement…
        </p>
      }
    >
      <FeuillePartageContent params={params} />
    </Suspense>
  );
}
