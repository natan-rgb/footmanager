"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { playerDisplayName } from "@/lib/player-profile";
import { supabase } from "@/lib/supabase/client";
import { POSITION_LABELS, type Player } from "@/lib/types";

type MatchHit = {
  id: string;
  opponent: string;
  match_date: string | null;
  home_score: number | null;
  away_score: number | null;
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatMatchDate(value: string | null) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
}

type GlobalSearchProps = {
  /** Ferme le menu « Plus » si ouvert. */
  onOpenChange?: (open: boolean) => void;
};

/** Recherche globale header : joueur → fiche, adversaire → feuille. */
export function GlobalSearch({ onOpenChange }: GlobalSearchProps) {
  const router = useRouter();
  const panelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<MatchHit[]>([]);
  const [error, setError] = useState<string | null>(null);

  const setOpenSafe = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
      if (!next) setQuery("");
    },
    [onOpenChange],
  );

  const loadIndex = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [playersRes, matchesRes] = await Promise.all([
      supabase
        .from("players")
        .select("*")
        .order("jersey_number", { ascending: true }),
      supabase
        .from("match_sheets")
        .select("id, opponent, match_date, home_score, away_score")
        .order("match_date", { ascending: false, nullsFirst: false })
        .limit(80),
    ]);
    if (playersRes.error || matchesRes.error) {
      setError(
        playersRes.error?.message ??
          matchesRes.error?.message ??
          "Recherche indisponible.",
      );
      setPlayers([]);
      setMatches([]);
    } else {
      setPlayers((playersRes.data as Player[]) ?? []);
      setMatches((matchesRes.data as MatchHit[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadIndex();
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open, loadIndex]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenSafe(false);
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpenSafe]);

  useEffect(() => {
    function onHotkey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") {
        return;
      }
      event.preventDefault();
      setOpenSafe(true);
    }
    window.addEventListener("keydown", onHotkey);
    return () => window.removeEventListener("keydown", onHotkey);
  }, [setOpenSafe]);

  const q = normalize(query);
  const playerHits = useMemo(() => {
    if (!q) return [] as Player[];
    return players
      .filter((p) => {
        const name = normalize(playerDisplayName(p));
        const jersey = String(p.jersey_number ?? "");
        return name.includes(q) || jersey === q || jersey.startsWith(q);
      })
      .slice(0, 8);
  }, [players, q]);

  const matchHits = useMemo(() => {
    if (!q) return [] as MatchHit[];
    return matches
      .filter((m) => normalize(m.opponent ?? "").includes(q))
      .slice(0, 8);
  }, [matches, q]);

  const hasQuery = q.length > 0;
  const empty =
    hasQuery && !loading && playerHits.length === 0 && matchHits.length === 0;

  function go(href: string) {
    setOpenSafe(false);
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpenSafe(true)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-white/[0.03] text-white transition hover:bg-white/5"
        aria-label="Rechercher un joueur ou un adversaire"
        aria-expanded={open}
        aria-controls={panelId}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[80]" id={panelId} role="dialog" aria-modal="true" aria-label="Recherche">
          <button
            type="button"
            className="absolute inset-0 bg-black/70"
            aria-label="Fermer la recherche"
            onClick={() => setOpenSafe(false)}
          />
          <div className="absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] mx-auto w-full max-w-lg px-3 sm:top-16 sm:px-4">
            <div className="overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[var(--panel-solid)] shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
              <div className="flex items-center gap-2 border-b border-[var(--line)] px-3 py-2.5">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-5 w-5 shrink-0 text-[var(--mist)]"
                  aria-hidden
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Joueur, n°, adversaire…"
                  autoComplete="off"
                  enterKeyHint="search"
                  className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-[var(--mist)]"
                />
                <kbd className="hidden shrink-0 rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--mist)] sm:inline">
                  esc
                </kbd>
              </div>

              <div className="max-h-[min(70dvh,28rem)] overflow-y-auto p-2">
                {error ? (
                  <p className="px-2 py-3 text-sm text-red-200">{error}</p>
                ) : null}
                {loading && !hasQuery ? (
                  <p className="px-2 py-3 text-sm text-[var(--mist)]">
                    Chargement…
                  </p>
                ) : null}
                {!hasQuery && !loading ? (
                  <p className="px-2 py-3 text-sm text-[var(--mist)]">
                    Tape un nom, un numéro, ou un adversaire.
                  </p>
                ) : null}
                {empty ? (
                  <p className="px-2 py-3 text-sm text-[var(--mist)]">
                    Aucun résultat pour « {query.trim()} ».
                  </p>
                ) : null}

                {playerHits.length > 0 ? (
                  <section className="mb-2">
                    <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--mist)]">
                      Joueurs
                    </p>
                    <ul className="space-y-0.5">
                      {playerHits.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => go(`/joueurs/${p.id}`)}
                            className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-white/5"
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-sm text-[var(--turf-bright)]">
                              {p.jersey_number}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-white">
                                {playerDisplayName(p)}
                              </span>
                              <span className="text-xs text-[var(--mist)]">
                                {POSITION_LABELS[p.position]}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {matchHits.length > 0 ? (
                  <section>
                    <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--mist)]">
                      Adversaires / matchs
                    </p>
                    <ul className="space-y-0.5">
                      {matchHits.map((m) => {
                        const dateLabel = formatMatchDate(m.match_date);
                        const scored =
                          m.home_score != null && m.away_score != null;
                        return (
                          <li key={m.id}>
                            <button
                              type="button"
                              onClick={() => go(`/matchs/${m.id}`)}
                              className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-white/5"
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-semibold text-white">
                                  vs {m.opponent?.trim() || "Adversaire"}
                                </span>
                                <span className="text-xs text-[var(--mist)]">
                                  {dateLabel ?? "Date libre"}
                                  {scored
                                    ? ` · ${m.home_score}-${m.away_score}`
                                    : " · à jouer"}
                                </span>
                              </span>
                              <span className="shrink-0 text-[var(--turf-bright)]">
                                →
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : null}

                {!hasQuery ? (
                  <p className="border-t border-[var(--line)] px-2 pt-2 text-center text-[11px] text-[var(--mist)]">
                    Raccourci{" "}
                    <Link
                      href="/joueurs"
                      className="text-[var(--turf-bright)]"
                      onClick={() => setOpenSafe(false)}
                    >
                      Effectif
                    </Link>{" "}
                    ·{" "}
                    <kbd className="rounded border border-[var(--line)] px-1">
                      ⌘K
                    </kbd>
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
