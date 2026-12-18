"use client";

import { Suspense, use } from "react";
import { ShareNotePublicView } from "@/components/ShareNotePublicView";

function PartageNoteContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <ShareNotePublicView token={token} />;
}

export default function PartageNotePage({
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
      <PartageNoteContent params={params} />
    </Suspense>
  );
}
