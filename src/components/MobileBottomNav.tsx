"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function IconHome({ className = "h-5 w-5" }: { className?: string }) {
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
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M10 21v-6h4v6" />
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
      <circle cx="8.2" cy="7.3" r="2.2" opacity="0.55" />
      <path
        d="M3.6 18.8c0-2.5 2-4.5 4.6-4.5 1.1 0 2.1.4 2.9 1"
        opacity="0.55"
      />
      <circle cx="14.8" cy="7.1" r="2.55" />
      <path d="M9.6 19.2v-.7c0-2.7 2.2-4.9 4.9-4.9 2.8 0 5 2.2 5 4.9v.7" />
    </svg>
  );
}

function IconMatches({ className = "h-5 w-5" }: { className?: string }) {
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
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M4 20h16" />
      <path d="M7 20V10h3v10" />
      <path d="M10.5 20V7h3v13" />
      <path d="M14 20V13h3v7" />
    </svg>
  );
}

function IconPlus({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

const items = [
  { href: "/", label: "Accueil", icon: IconHome, match: (p: string) => p === "/" },
  {
    href: "/joueurs",
    label: "Effectif",
    icon: IconSquad,
    match: (p: string) => p.startsWith("/joueurs"),
  },
  {
    href: "/matchs/nouveau",
    label: "Créer",
    icon: IconPlus,
    match: (p: string) => p.startsWith("/matchs/nouveau"),
    primary: true,
  },
  {
    href: "/matchs",
    label: "Matchs",
    icon: IconMatches,
    match: (p: string) =>
      p.startsWith("/matchs") && !p.startsWith("/matchs/nouveau"),
  },
  {
    href: "/ligue",
    label: "Ligue",
    icon: IconLeague,
    match: (p: string) => p.startsWith("/ligue"),
  },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();

  if (pathname.startsWith("/partage")) {
    return null;
  }

  return (
    <nav
      aria-label="Navigation rapide"
      className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--ink)] pb-[max(0.35rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5 gap-0.5 px-1.5 pt-1.5 md:max-w-3xl md:gap-1 md:px-3">
        {items.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          const primary = "primary" in item && item.primary;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[3.65rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10px] font-semibold tracking-wide ${
                  primary
                    ? active
                      ? "text-[var(--turf-bright)]"
                      : "text-white"
                    : active
                      ? "bg-[var(--turf)]/25 text-[var(--turf-bright)]"
                      : "text-[var(--mist)] active:bg-white/5"
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center ${
                    primary
                      ? `-mt-3 mb-0.5 h-12 w-12 rounded-full bg-[var(--turf-bright)] text-[var(--ink)] ring-4 ring-[var(--ink)] ${
                          active ? "brightness-110" : ""
                        }`
                      : "h-6 w-6"
                  }`}
                >
                  <Icon
                    className={primary ? "h-[1.2rem] w-[1.2rem]" : "h-5 w-5"}
                  />
                </span>
                <span className={active && !primary ? "font-bold" : undefined}>
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
