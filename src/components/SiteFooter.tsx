"use client";

import { useEffect, useState } from "react";
import { BrandName } from "@/components/BrandName";
import { ClubLogo } from "@/components/ClubLogo";
import { fetchTeamProfile } from "@/lib/team";

export function SiteFooter() {
  const [teamName, setTeamName] = useState("Mon équipe");
  const [motto, setMotto] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    setYear(new Date().getFullYear());
    void fetchTeamProfile().then((profile) => {
      setTeamName(profile.name);
      setMotto(profile.motto);
      setLogoUrl(profile.logoUrl);
    });

    function onTeamUpdate(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setTeamName(detail);
    }
    function onMottoUpdate(event: Event) {
      setMotto((event as CustomEvent<string>).detail ?? "");
    }
    function onLogoUpdate(event: Event) {
      setLogoUrl((event as CustomEvent<string | null>).detail ?? null);
    }

    window.addEventListener("team-name-updated", onTeamUpdate);
    window.addEventListener("team-motto-updated", onMottoUpdate);
    window.addEventListener("team-logo-updated", onLogoUpdate);
    return () => {
      window.removeEventListener("team-name-updated", onTeamUpdate);
      window.removeEventListener("team-motto-updated", onMottoUpdate);
      window.removeEventListener("team-logo-updated", onLogoUpdate);
    };
  }, []);

  const displayName = ready ? teamName : "Mon équipe";
  const displayMotto = ready ? motto : "";
  const displayLogo = ready ? logoUrl : null;

  return (
    <footer className="mt-auto border-t border-[var(--line)] bg-[var(--ink)] pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 lg:px-10">
        <div className="flex items-center gap-3">
          <ClubLogo
            src={displayLogo}
            alt={displayName}
            size="sm"
            className="!h-10 !w-10 shrink-0 ring-1 ring-white/10"
          />
          <div className="min-w-0 space-y-0.5">
            <BrandName className="text-base text-[var(--turf-bright)]" />
            <p
              className="truncate text-sm font-semibold uppercase tracking-[0.08em] text-white"
              suppressHydrationWarning
            >
              {displayName}
            </p>
            {displayMotto ? (
              <p className="truncate text-xs leading-relaxed text-[var(--mist)]">
                {displayMotto}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-1 border-t border-[var(--line)] pt-4 text-xs text-[var(--mist)] sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <p suppressHydrationWarning>
            © {year ?? ""} {displayName}
          </p>
          <p suppressHydrationWarning>
            Propulsé par{" "}
            <span className="font-medium text-white/85">FootManager</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
