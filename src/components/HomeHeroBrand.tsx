"use client";

import { useEffect, useState } from "react";
import { BrandName } from "@/components/BrandName";
import { ClubLogo } from "@/components/ClubLogo";
import { fetchTeamProfile } from "@/lib/team";

/** Logo + FootManager sur l’accueil. */
export function HomeHeroBrand() {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("Mon équipe");

  useEffect(() => {
    void fetchTeamProfile().then((profile) => {
      setLogoUrl(profile.logoUrl);
      setTeamName(profile.name);
    });

    function onLogoUpdate(event: Event) {
      setLogoUrl((event as CustomEvent<string | null>).detail ?? null);
    }
    function onTeamUpdate(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setTeamName(detail);
    }

    window.addEventListener("team-logo-updated", onLogoUpdate);
    window.addEventListener("team-name-updated", onTeamUpdate);
    return () => {
      window.removeEventListener("team-logo-updated", onLogoUpdate);
      window.removeEventListener("team-name-updated", onTeamUpdate);
    };
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-3 sm:gap-5">
      <ClubLogo src={logoUrl} alt={teamName} size="lg" />
      <BrandName className="text-3xl leading-none text-[var(--turf-bright)] sm:text-5xl" />
    </div>
  );
}
