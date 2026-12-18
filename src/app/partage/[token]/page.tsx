"use client";

import { Suspense, use } from "react";
import { WorkPointsPublicView } from "@/components/WorkPointsPublicView";

function PartageJoueurContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <WorkPointsPublicView token={token} />;
}

export default function PartageJoueurPage({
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
      <PartageJoueurContent params={params} />
    </Suspense>
  );
}
