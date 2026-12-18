"use client";

import { Suspense, use } from "react";
import { TeamPhotoPublicView } from "@/components/TeamPhotoPublicView";

function PartagePhotoContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <TeamPhotoPublicView token={token} />;
}

export default function PartagePhotoPage({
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
      <PartagePhotoContent params={params} />
    </Suspense>
  );
}