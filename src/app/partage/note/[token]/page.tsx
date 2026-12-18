"use client";

import { use } from "react";
import { ShareNotePublicView } from "@/components/ShareNotePublicView";

export default function PartageNotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <ShareNotePublicView token={token} />;
}
