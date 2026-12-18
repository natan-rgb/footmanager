"use client";

import { use } from "react";
import { WorkPointsPublicView } from "@/components/WorkPointsPublicView";

export default function PartageJoueurPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  return <WorkPointsPublicView token={token} />;
}
