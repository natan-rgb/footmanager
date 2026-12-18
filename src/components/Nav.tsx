"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import { GlobalSearch } from "@/components/GlobalSearch";
import { fetchTeamProfile } from "@/lib/team";

function IconHome({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M10 21v-6h4v6" />
    </svg>
  );
}

function IconClub({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {/* Écusson du club */}
      <path d="M12 2.8 5.2 5.5v5.5c0 4.5 3 8.5 6.8 9.7 3.8-1.2 6.8-5.2 6.8-9.7V5.5Z" />
      {/* Ballon (pentagone central) */}
      <circle cx="12" cy="11.2" r="3.2" />
      <path
        d="M12 9.15 13.55 10.25 13 12.05h-2l-.55-1.8Z"
        fill="currentColor"
        stroke="none"
        opacity="0.95"
      />
      <path d="M12 9.15 10.2 8.55" />
      <path d="M12 9.15 13.8 8.55" />
      <path d="M13.55 10.25 14.85 10.95" />
      <path d="M10.45 10.25 9.15 10.95" />
      <path d="M13 12.05 13.55 13.55" />
      <path d="M11 12.05 10.45 13.55" />
    </svg>
  );
}

function IconSquad({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {/* Duo — arrière */}
      <circle cx="8.2" cy="7.3" r="2.2" opacity="0.55" />
      <path
        d="M3.6 18.8c0-2.5 2-4.5 4.6-4.5 1.1 0 2.1.4 2.9 1"
        opacity="0.55"
      />
      {/* Duo — avant */}
      <circle cx="14.8" cy="7.1" r="2.55" />
      <path d="M9.6 19.2v-.7c0-2.7 2.2-4.9 4.9-4.9 2.8 0 5 2.2 5 4.9v.7" />
    </svg>
  );
}

function IconMatches({
  className = "h-[1.4rem] w-[1.4rem]",
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="2.5" y="4.5" width="19" height="15" rx="1.5" />
      <path d="M2.5 12h19" />
      <circle cx="12" cy="12" r="2.6" />
      <circle cx="12" cy="12" r="0.7" fill="currentColor" stroke="none" />
      <path d="M2.5 8.2h3.2v7.6H2.5" />
      <path d="M21.5 8.2h-3.2v7.6H21.5" />
      <path d="M2.5 10h1.4v4H2.5" />
      <path d="M21.5 10h-1.4v4H21.5" />
    </svg>
  );
}

function IconRanking({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3.2 14.6 8.1l5.2 0.8-3.8 3.7 0.9 5.2L12 15.4l-4.9 2.4 0.9-5.2-3.8-3.7 5.2-0.8Z" />
      <path d="M12 3.2v4.9" />
      <path d="M7.1 17.8 9.6 13.9" />
      <path d="M16.9 17.8 14.4 13.9" />
    </svg>
  );
}

function IconLeague({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M4 20h16" />
      <path d="M7 20V10h3v10" />
      <path d="M10.5 20V7h3v13" />
      <path d="M14 20V13h3v7" />
      <path d="M6 7h4" />
      <path d="M10 4h4" />
      <path d="M14 10h4" />
    </svg>
  );
}

function IconCards({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {/* Carton jaune (incliné) */}
      <rect
        x="5.2"
        y="4"
        width="7.2"
        height="10.5"
        rx="1.1"
        transform="rotate(-12 8.8 9.25)"
        fill="currentColor"
        stroke="none"
        opacity="0.4"
      />
      <rect
        x="5.2"
        y="4"
        width="7.2"
        height="10.5"
        rx="1.1"
        transform="rotate(-12 8.8 9.25)"
      />
      {/* Carton rouge (devant) */}
      <rect
        x="11.6"
        y="7.2"
        width="7.2"
        height="10.5"
        rx="1.1"
        transform="rotate(10 15.2 12.45)"
        fill="currentColor"
        stroke="none"
        opacity="0.9"
      />
      <rect
        x="11.6"
        y="7.2"
        width="7.2"
        height="10.5"
        rx="1.1"
        transform="rotate(10 15.2 12.45)"
      />
    </svg>
  );
}

const links: {
  href: string;
  label: string;
  icon: ReactNode;
}[] = [
  { href: "/", label: "Accueil", icon: <IconHome /> },
  { href: "/equipe", label: "Club", icon: <IconClub /> },
  { href: "/joueurs", label: "Effectif", icon: <IconSquad /> },
  { href: "/cartons", label: "Cartons", icon: <IconCards /> },
  { href: "/matchs", label: "Matchs", icon: <IconMatches /> },
  { href: "/ligue", label: "Ligue", icon: <IconLeague /> },
  { href: "/classement", label: "Buteurs & passes", icon: <IconRanking /> },
];

/** Photos / Objectifs / Bilan vivent dans Club — « Plus » reste court. */
const mobileMoreLinks = links.filter(
  (link) => !["/", "/joueurs", "/matchs", "/ligue"].includes(link.href),
);

function isClubSpace(pathname: string) {
  return (
    pathname.startsWith("/equipe") ||
    pathname.startsWith("/photos") ||
    pathname.startsWith("/objectifs") ||
    pathname.startsWith("/bilan")
  );
}

/** Nav principale tablette / desktop (remplace la barre du bas). */
const tabletPrimaryLinks: { href: string; label: string }[] = [
  { href: "/", label: "Accueil" },
  { href: "/joueurs", label: "Effectif" },
  { href: "/matchs/nouveau", label: "Créer" },
  { href: "/matchs", label: "Matchs" },
  { href: "/ligue", label: "Ligue" },
];

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/equipe") return isClubSpace(pathname);
  return pathname.startsWith(href);
}

export function Nav() {
  const pathname = usePathname();
  const menuId = useId();
  const [teamName, setTeamName] = useState("Mon équipe");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const isSharePage = pathname.startsWith("/partage");

  useEffect(() => {
    if (isSharePage) return;

    void fetchTeamProfile().then((profile) => {
      setTeamName(profile.name);
      setLogoUrl(profile.logoUrl);
    });

    function onTeamUpdate(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setTeamName(detail);
    }

    function onLogoUpdate(event: Event) {
      const detail = (event as CustomEvent<string | null>).detail;
      setLogoUrl(detail ?? null);
    }

    window.addEventListener("team-name-updated", onTeamUpdate);
    window.addEventListener("team-logo-updated", onLogoUpdate);
    return () => {
      window.removeEventListener("team-name-updated", onTeamUpdate);
      window.removeEventListener("team-logo-updated", onLogoUpdate);
    };
  }, [isSharePage]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // Lien parents : pas de menu coach
  if (isSharePage) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--ink)] pt-[env(safe-area-inset-top)]">
      {/* Barre toujours au-dessus du fond sombre du menu Plus */}
      <div className="relative z-[60] mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-8 sm:py-3 lg:gap-6 lg:px-10 lg:py-3.5">
        <Link
          href="/"
          aria-label={teamName}
          className="flex min-w-0 items-center gap-3"
          onClick={() => setMenuOpen(false)}
        >
          <ClubLogo
            src={logoUrl}
            alt={teamName}
            size="sm"
            className="!h-10 !w-10 shrink-0 ring-1 ring-white/10 sm:!h-11 sm:!w-11"
          />
          <span className="truncate text-sm font-semibold uppercase tracking-[0.08em] text-white">
            {teamName}
          </span>
        </Link>

        {/* Liens principaux dès tablette — barre du bas réservée au téléphone */}
        <nav
          aria-label="Navigation principale"
          className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex md:gap-1.5"
        >
          {tabletPrimaryLinks.map((link) => {
            const active =
              link.href === "/matchs/nouveau"
                ? pathname.startsWith("/matchs/nouveau")
                : link.href === "/matchs"
                  ? pathname.startsWith("/matchs") &&
                    !pathname.startsWith("/matchs/nouveau")
                  : isActivePath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`tap-scale inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-semibold transition lg:px-4 ${
                  active
                    ? "bg-[var(--turf)]/25 text-[var(--turf-bright)]"
                    : "text-[var(--mist)] hover:bg-white/5 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <GlobalSearch onOpenChange={(next) => next && setMenuOpen(false)} />
          {/* « Plus » — pages hors barre du bas / nav tablette */}
          <button
            type="button"
            className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition ${
              menuOpen ||
              mobileMoreLinks.some((l) => isActivePath(pathname, l.href))
                ? "border-[var(--turf-bright)]/45 bg-[var(--turf)]/20 text-[var(--turf-bright)] shadow-[0_0_20px_var(--turf-glow)]"
                : "border-[var(--line)] bg-white/[0.03] text-white hover:bg-white/5 active:bg-white/10"
            }`}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? "Fermer le menu" : "Plus de pages"}
            onClick={(event) => {
              event.stopPropagation();
              setMenuOpen((open) => !open);
            }}
          >
            {menuOpen ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-5 w-5"
                aria-hidden
              >
                <path d="M6 6l12 12" />
                <path d="M18 6 6 18" />
              </svg>
            ) : (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="h-5 w-5"
                  aria-hidden
                >
                  <circle cx="5" cy="12" r="1.5" fill="currentColor" />
                  <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                  <circle cx="19" cy="12" r="1.5" fill="currentColor" />
                </svg>
                <span className="pr-0.5 text-xs">Plus</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Menu Plus — panneau sous la barre, fond sombre en dessous */}
      {menuOpen ? (
        <>
          <div
            role="presentation"
            className="fixed inset-0 z-[45] bg-black/70"
            onPointerDown={(event) => {
              event.preventDefault();
              setMenuOpen(false);
            }}
          />
          <nav
            id={menuId}
            aria-label="Plus de pages"
            className="relative z-[55] max-h-[min(78dvh,36rem)] overflow-y-auto border-t border-[var(--line)] bg-[var(--panel-solid)] px-3 py-3 sm:px-4 sm:py-4"
          >
            <p className="mb-2.5 px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--mist)]">
              Plus de pages
            </p>
            <ul className="mx-auto flex max-w-6xl flex-col gap-1.5 sm:grid sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-3">
              {mobileMoreLinks.map((link) => {
                const active = isActivePath(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                      className={`flex min-h-12 items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold sm:min-h-[4.5rem] sm:flex-col sm:justify-center sm:gap-1.5 sm:px-2 sm:text-center sm:font-medium ${
                        active
                          ? "bg-[var(--turf)] text-white shadow-[0_8px_24px_var(--turf-glow)]"
                          : "border border-[var(--line)] bg-white/[0.03] text-white/90 hover:text-white active:bg-white/10 sm:text-[var(--mist)]"
                      }`}
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center">
                        {link.icon}
                      </span>
                      <span className="min-w-0 flex-1 sm:flex-none">
                        {link.label}
                      </span>
                      <span
                        className="text-[var(--mist)] sm:hidden"
                        aria-hidden
                      >
                        ›
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </>
      ) : (
        <div id={menuId} hidden />
      )}
    </header>
  );
}
