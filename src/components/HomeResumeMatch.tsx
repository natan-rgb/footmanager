"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type ResumeMatch = {
  id: string;
  opponent: string;
  match_date: string | null;
  title: string;
  home_score: number | null;
  away_score: number | null;
};

function formatShortDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function HomeResumeMatch() {
  const [match, setMatch] = useState<ResumeMatch | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("match_sheets")
      .select("id, title, opponent, match_date, home_score, away_score, updated_at")
      .order("updated_at", { ascending: false })
      .limit(12);

    if (error || !data?.length) {
      setMatch(null);
      setLoading(false);
      return;
    }

    type Row = ResumeMatch & { updated_at: string };
    const rows = data as Row[];
    const unfinished = rows.find(
      (m) => m.home_score === null || m.away_score === null,
    );
    const pick = unfinished ?? rows[0]!;
    setMatch({
      id: pick.id,
      title: pick.title,
      opponent: pick.opponent?.trim() || "Adversaire",
      match_date: pick.match_date,
      home_score: pick.home_score,
      away_score: pick.away_score,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || !match) return null;

  const dateLabel = formatShortDate(match.match_date);
  const hasScore =
    match.home_score !== null && match.away_score !== null;
  const detail = hasScore
    ? `Dernier · ${match.home_score}-${match.away_score}`
    : dateLabel
      ? `À préparer · ${dateLabel}`
      : "Reprendre la feuille";

  return (
    <Link
      href={`/matchs/${match.id}`}
      className="tap-scale flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-[var(--turf-bright)]/45 bg-[var(--turf)]/20 px-4 py-3 active:scale-[0.99]"
    >
      <span className="min-w-0 text-left">
        <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--turf-bright)]">
          {hasScore ? "Dernière feuille" : "Reprendre"}
        </span>
        <span className="mt-0.5 block truncate text-base font-semibold text-white">
          vs {match.opponent}
        </span>
        <span className="mt-0.5 block truncate text-xs text-[var(--mist)]">
          {detail}
        </span>
      </span>
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--turf-bright)] text-[var(--ink)]"
        aria-hidden
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
        >
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      </span>
    </Link>
  );
}
