"use client";

import { use } from "react";
import { TeamPhotoPublicView } from "@/components/TeamPhotoPublicView";

export default function PartagePhotoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <TeamPhotoPublicView token={token} />;
}
