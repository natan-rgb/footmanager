"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import {
  FORMAT_LABELS,
  VENUE_LABELS,
  type MatchSheet,
} from "@/lib/types";

function formatDate(value: string | null) {
  if (!value) return "Date non définie";
  return new Date(`${value}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchSearchBlob(match: MatchSheet) {
  const venueLabel = VENUE_LABELS[match.venue] ?? "";
  const pitch = match.pitch_name?.trim() ?? "";
  const opponent = match.opponent?.trim() ?? "";
  const title = match.title?.trim() ?? "";
  const score =
    match.home_score !== null && match.away_score !== null
      ? `${match.home_score}-${match.away_score} ${match.home_score} ${match.away_score}`
      : "";

  return normalizeSearch(
    [opponent, pitch, venueLabel, score, title].filter(Boolean).join(" "),
  );
}

function isMatchPlayed(match: MatchSheet) {
  return (
    Boolean(match.simulated_at) ||
    (match.home_score !== null && match.away_score !== null)
  );
}

type MatchCategory = "tous" | "a_jouer" | "joues";

const CATEGORY_LABELS: Record<MatchCategory, string> = {
  tous: "Tous",
  a_jouer: "À jouer",
  joues: "Matchs joués",
};

export function MatchesList() {
  const [matches, setMatches] = useState<MatchSheet[]>([]);
  const [teamName, setTeamName] = useState("Mon équipe");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MatchCategory>("tous");

  const loadMatches = useCallback(async () => {
    setError(null);
    const [{ data, error: err }, profile] = await Promise.all([
      supabase
        .from("match_sheets")
        .select("*")
        .order("match_date", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false }),
      fetchTeamProfile(),
    ]);

    setTeamName(profile.name);

    if (err) {
      setError(err.message);
      setMatches([]);
    } else {
      setMatches((data as MatchSheet[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadMatches();

    function onUpdate(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setTeamName(detail);
    }

    window.addEventListener("team-name-updated", onUpdate);
    return () => window.removeEventListener("team-name-updated", onUpdate);
  }, [loadMatches]);

  const counts = useMemo(() => {
    let aJouer = 0;
    let joues = 0;
    for (const match of matches) {
      if (isMatchPlayed(match)) joues += 1;
      else aJouer += 1;
    }
    return { tous: matches.length, a_jouer: aJouer, joues };
  }, [matches]);

  const filtered = useMemo(() => {
    const byCategory = matches.filter((match) => {
      if (category === "joues") return isMatchPlayed(match);
      if (category === "a_jouer") return !isMatchPlayed(match);
      return true;
    });

    const q = normalizeSearch(query);
    if (!q) return byCategory;

    return byCategory.filter((match) => {
      const blob = matchSearchBlob(match);
      if (blob.includes(q)) return true;

      const opponent = normalizeSearch(match.opponent ?? "");
      if (opponent.startsWith(q)) return true;

      const pitch = normalizeSearch(match.pitch_name ?? "");
      if (pitch.startsWith(q)) return true;

      const venue = normalizeSearch(VENUE_LABELS[match.venue] ?? "");
      if (venue.startsWith(q)) return true;

      if (
        match.home_score !== null &&
        match.away_score !== null
      ) {
        const scoreDash = `${match.home_score}-${match.away_score}`;
        const scoreSpace = `${match.home_score} ${match.away_score}`;
        if (
          scoreDash.includes(q) ||
          scoreSpace.includes(q) ||
          String(match.home_score) === q ||
          String(match.away_score) === q
        ) {
          return true;
        }
      }

      return false;
    });
  }, [matches, query, category]);

  async function handleDelete(id: string) {
    if (!confirm("Supprimer ce match et sa feuille ?")) return;
    setError(null);
    const { error: err } = await supabase
      .from("match_sheets")
      .delete()
      .eq("id", id);
    if (err) setError(err.message);
    else await loadMatches();
  }

  return (
    <div className="space-y-5 sm:space-y-8">
      <p className="text-sm text-[var(--mist)]">
        {loading
          ? "\u00a0"
          : query.trim() || category !== "tous"
            ? `${filtered.length} / ${counts[category]} match${counts[category] === 1 ? "" : "s"}`
            : `${matches.length} match${matches.length === 1 ? "" : "s"}`}
      </p>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-[var(--mist)]">Chargement des matchs…</p>
      ) : matches.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center text-[var(--mist)]">
          Aucun match pour l&apos;instant.{" "}
          <Link
            href="/matchs/nouveau"
            className="font-semibold text-[var(--turf-bright)] hover:underline"
          >
            Créer un match
          </Link>{" "}
          pour commencer.
        </p>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Catégorie de matchs"
            className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--ink-elevated)]/90 p-1"
          >
            {(["tous", "a_jouer", "joues"] as const).map((id) => {
              const active = category === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(id)}
                  className={`min-h-11 rounded-xl px-2 text-xs font-semibold transition active:scale-[0.98] sm:min-h-12 sm:text-sm ${
                    active
                      ? "bg-[var(--turf)] text-white shadow-[0_6px_18px_var(--turf-glow)]"
                      : "text-[var(--mist)] hover:text-white"
                  }`}
                >
                  {CATEGORY_LABELS[id]}
                  <span className="ml-1 opacity-70">({counts[id]})</span>
                </button>
              );
            })}
          </div>

          <label className="flex max-w-xl flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Filtrer
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Adversaire, stade, score (ex. 6-2)…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="field"
            />
          </label>

          {filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-10 text-center text-sm text-[var(--mist)]">
              {query.trim()
                ? `Aucun match ne correspond à « ${query.trim()} ».`
                : category === "joues"
                  ? "Aucun match joué pour l’instant. Enregistre un résultat sur une feuille."
                  : category === "a_jouer"
                    ? "Aucun match à jouer."
                    : "Aucun match."}
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 md:gap-3.5 xl:grid-cols-2">
              {filtered.map((match) => {
                const hasScore =
                  match.home_score !== null && match.away_score !== null;
                const played = isMatchPlayed(match);
                return (
                <li
                  key={match.id}
                  className="surface-card flex flex-col gap-3.5 p-4 md:p-5"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
                      <p className="truncate font-[family-name:var(--font-display)] text-xl uppercase tracking-wide text-white md:text-2xl">
                        {match.opponent
                          ? `vs ${match.opponent}`
                          : match.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`thumb-badge ${
                            played
                              ? "bg-[var(--turf)]/30 text-[var(--turf-bright)]"
                              : "bg-amber-500/25 text-amber-50"
                          }`}
                        >
                          {played ? "Joué" : "À jouer"}
                        </span>
                        <span className="thumb-badge bg-black/30 text-white/90">
                          {formatDate(match.match_date)}
                        </span>
                        <span className="meta-secondary hidden md:inline">
                          {FORMAT_LABELS[match.match_format] ?? "Foot à 11"}
                          {" · "}
                          {match.pitch_name?.trim() ||
                            VENUE_LABELS[match.venue] ||
                            "Domicile"}
                        </span>
                      </div>
                    </div>
                    {hasScore ? (
                      <p className="score-display shrink-0">
                        {match.home_score}-{match.away_score}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex w-full shrink-0 items-center gap-2">
                    <Link
                      href={`/matchs/${match.id}`}
                      className="btn-primary min-h-11 flex-1 px-4 text-center md:min-h-10 md:py-2"
                    >
                      Feuille
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDelete(match.id)}
                      title="Supprimer"
                      aria-label={`Supprimer ${match.opponent || match.title || "ce match"}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] text-red-300 active:bg-white/10 md:h-10 md:w-10"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4"
                        aria-hidden
                      >
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path d="M19 6l-1 14H6L5 6" />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                      </svg>
                    </button>
                  </div>
                </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
