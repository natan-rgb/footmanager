"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  fetchMatchReminders,
  type MatchReminder,
} from "@/lib/match-reminders";
import { supabase } from "@/lib/supabase/client";

type NextMatch = {
  id: string;
  opponent: string;
  matchDate: string | null;
};

export function MatchReminders() {
  const [reminders, setReminders] = useState<MatchReminder[]>([]);
  const [nextMatch, setNextMatch] = useState<NextMatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { reminders: data, error: err } = await fetchMatchReminders();
    if (err) setError(err);
    else setReminders(data);

    if (!err && data.length === 0) {
      const today = new Date().toISOString().slice(0, 10);
      const { data: upcoming } = await supabase
        .from("match_sheets")
        .select("id, opponent, match_date")
        .is("simulated_at", null)
        .is("home_score", null)
        .gte("match_date", today)
        .order("match_date", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (upcoming) {
        setNextMatch({
          id: upcoming.id as string,
          opponent: ((upcoming.opponent as string) ?? "").trim() || "Adversaire",
          matchDate: (upcoming.match_date as string) ?? null,
        });
      } else {
        setNextMatch(null);
      }
    } else {
      setNextMatch(null);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <section className="space-y-3" aria-busy="true">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
          Prochain match
        </p>
        <div className="min-h-[5.5rem] animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--panel-solid)]" />
      </section>
    );
  }

  if (reminders.length === 0 && !error) {
    if (nextMatch) {
      const dateLabel = nextMatch.matchDate
        ? new Date(`${nextMatch.matchDate}T12:00:00`).toLocaleDateString(
            "fr-FR",
            { weekday: "short", day: "numeric", month: "short" },
          )
        : null;
      return (
        <section className="space-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
            Prochain match
          </p>
          <Link
            href={`/matchs/${nextMatch.id}`}
            className="surface-card flex items-center justify-between gap-3 p-4"
          >
            <div className="min-w-0">
              <p className="truncate font-[family-name:var(--font-display)] text-lg uppercase tracking-wide text-white">
                vs {nextMatch.opponent}
              </p>
              <p className="text-xs text-[var(--mist)]">
                {dateLabel ?? "Date à préciser"} · ouvrir la feuille
              </p>
            </div>
            <span className="shrink-0 text-[var(--turf-bright)]">→</span>
          </Link>
        </section>
      );
    }

    return (
      <section className="space-y-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
          Prochain match
        </p>
        <div className="rounded-2xl border border-dashed border-[var(--line)] px-4 py-5 text-center">
          <p className="text-sm text-[var(--mist)]">
            Aucun match imminent.
          </p>
          <Link
            href="/matchs/nouveau"
            className="mt-2 inline-block text-sm font-semibold text-[var(--turf-bright)]"
          >
            Créer un match
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
          Prochain match
        </p>
        <p className="text-xs text-[var(--mist)]">Jour J → J-2</p>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <ul className="space-y-2.5">
        {reminders.map((r) => {
          const urgent =
            r.daysUntil <= 1 || r.issues.some((i) => !i.startsWith("Prêt"));
          const dateLabel = r.matchDate
            ? new Date(`${r.matchDate}T12:00:00`).toLocaleDateString("fr-FR", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })
            : null;
          return (
            <li key={r.matchId}>
              <Link
                href={`/matchs/${r.matchId}`}
                className={`surface-card block space-y-2 p-4 ${
                  urgent
                    ? "border-amber-400/35 bg-amber-500/10"
                    : "hover:border-[var(--turf-bright)]/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-[family-name:var(--font-display)] text-lg uppercase tracking-wide text-white">
                      vs {r.opponent}
                    </p>
                    <p className="text-xs text-[var(--mist)]">
                      {r.whenLabel}
                      {dateLabel ? ` · ${dateLabel}` : ""}
                    </p>
                  </div>
                  <span
                    className={`thumb-badge shrink-0 ${
                      r.daysUntil === 0
                        ? "bg-[var(--turf)]/35 text-[var(--turf-bright)]"
                        : "bg-amber-500/30 text-amber-50"
                    }`}
                  >
                    {r.whenLabel}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {r.issues.slice(0, 3).map((issue) => (
                    <li
                      key={issue}
                      className={`text-[0.95rem] font-medium ${
                        issue.startsWith("Prêt")
                          ? "text-[var(--turf-bright)]"
                          : "text-amber-50"
                      }`}
                    >
                      {issue.startsWith("Prêt") ? "✓ " : "• "}
                      {issue}
                    </li>
                  ))}
                </ul>
                {r.opponentMemoryLine ? (
                  <p className="rounded-lg bg-black/30 px-3 py-2 text-sm font-medium text-white/90">
                    {r.opponentMemoryLine}
                  </p>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
