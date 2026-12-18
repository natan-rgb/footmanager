"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatMinutes } from "@/lib/playing-time";
import {
  buildSeasonReviewShareText,
  fetchSeasonReview,
  type SeasonReview as SeasonReviewData,
} from "@/lib/season-review";
import { sharePreferWhatsApp, shareResultMessage } from "@/lib/share";
import { toastError, toastSuccess } from "@/lib/toast";

function formLabel(r: "W" | "D" | "L") {
  return r === "W" ? "V" : r === "D" ? "N" : "D";
}

function formClass(r: "W" | "D" | "L") {
  if (r === "W") return "bg-[var(--turf)] text-white";
  if (r === "D") return "bg-white/15 text-white";
  return "bg-red-500/80 text-white";
}

function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--ink)]/50 px-3 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
        {label}
      </p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-2xl tracking-wide text-white">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-[var(--mist)]">{hint}</p> : null}
    </div>
  );
}

export function SeasonReview() {
  const [review, setReview] = useState<SeasonReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const { review: data, error: err } = await fetchSeasonReview();
    if (err) {
      setError(err);
      setReview(null);
    } else {
      setReview(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleShare() {
    if (!review) return;
    setSharing(true);
    setError(null);
    const result = await sharePreferWhatsApp({
      title: `Bilan — ${review.teamName}`,
      text: buildSeasonReviewShareText(review),
    });
    if (result === "unavailable") {
      setError("Partage indisponible sur cet appareil.");
      toastError("Partage indisponible sur cet appareil.");
    } else {
      const message = shareResultMessage(result);
      if (message) toastSuccess(message);
    }
    setSharing(false);
  }

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement du bilan…</p>;
  }

  if (!review) {
    return (
      <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
        {error ?? "Impossible de charger le bilan."}
      </p>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[var(--mist)]">
          Généré automatiquement à partir des matchs joués, de l’effectif et des
          objectifs.
        </p>
        <button
          type="button"
          disabled={sharing || review.playedMatches === 0}
          onClick={() => void handleShare()}
          className="tap-scale btn-primary w-full disabled:opacity-40 sm:w-auto"
        >
          {sharing ? "…" : "WhatsApp"}
        </button>
      </div>

      {review.playedMatches === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center text-[var(--mist)]">
          Aucun match joué pour l’instant. Enregistre un résultat pour remplir
          le bilan.{" "}
          <Link href="/matchs" className="text-[var(--turf-bright)] underline">
            Voir les matchs
          </Link>
        </p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile label="Matchs" value={String(review.playedMatches)} />
            <StatTile
              label="Bilan"
              value={`${review.wins}V ${review.draws}N ${review.losses}D`}
              hint={`${review.points} pts`}
            />
            <StatTile
              label="Buts"
              value={`${review.goalsFor}-${review.goalsAgainst}`}
              hint={`${review.goalDiff >= 0 ? "+" : ""}${review.goalDiff} diff.`}
            />
            <StatTile
              label="Victoires"
              value={`${review.winRate}%`}
              hint={`${review.cleanSheets} clean sheet${review.cleanSheets !== 1 ? "s" : ""}`}
            />
          </section>

          {(review.currentWinStreak >= 2 || review.bestWinStreak >= 2) && (
            <section className="grid grid-cols-2 gap-2">
              <StatTile
                label="Série en cours"
                value={
                  review.currentWinStreak >= 2
                    ? `${review.currentWinStreak}V`
                    : "—"
                }
                hint={
                  review.currentWinStreak >= 2
                    ? "victoires d’affilée"
                    : "pas de série active"
                }
              />
              <StatTile
                label="Meilleure série"
                value={`${review.bestWinStreak}V`}
                hint="record de la saison"
              />
            </section>
          )}

          {review.recentForm.length > 0 && (
            <section className="surface-card space-y-3 p-4">
              <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
                Forme récente
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {review.recentForm.map((r, i) => (
                  <span
                    key={`${r}-${i}`}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold ${formClass(r)}`}
                  >
                    {formLabel(r)}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="grid gap-3 sm:grid-cols-2">
            {review.bestWin && (
              <div className="surface-card space-y-1 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                  Plus large victoire
                </p>
                <p className="font-[family-name:var(--font-display)] text-xl text-[var(--turf-bright)]">
                  {review.bestWin.home_score}-{review.bestWin.away_score}
                </p>
                <p className="text-sm text-white">
                  vs {review.bestWin.opponent}
                </p>
              </div>
            )}
            {review.heaviestDefeat && (
              <div className="surface-card space-y-1 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                  Plus lourde défaite
                </p>
                <p className="font-[family-name:var(--font-display)] text-xl text-red-200">
                  {review.heaviestDefeat.home_score}-
                  {review.heaviestDefeat.away_score}
                </p>
                <p className="text-sm text-white">
                  vs {review.heaviestDefeat.opponent}
                </p>
              </div>
            )}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="surface-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
                  Buteurs
                </h2>
                <Link
                  href="/classement"
                  className="text-xs font-semibold text-[var(--turf-bright)]"
                >
                  Voir tout
                </Link>
              </div>
              {review.topScorers.length === 0 ? (
                <p className="text-sm text-[var(--mist)]">Aucun buteur.</p>
              ) : (
                <ul className="space-y-2">
                  {review.topScorers.map((s) => (
                    <li
                      key={`g-${s.jersey}-${s.name}`}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate text-white">
                        N°{s.jersey} {s.name}
                      </span>
                      <span className="font-mono text-[var(--turf-bright)]">
                        {s.goals}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="surface-card space-y-3 p-4">
              <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
                Passeurs
              </h2>
              {review.topAssisters.length === 0 ? (
                <p className="text-sm text-[var(--mist)]">Aucun passeur.</p>
              ) : (
                <ul className="space-y-2">
                  {review.topAssisters.map((s) => (
                    <li
                      key={`a-${s.jersey}-${s.name}`}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate text-white">
                        N°{s.jersey} {s.name}
                      </span>
                      <span className="font-mono text-[var(--turf-bright)]">
                        {s.assists}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="surface-card space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
                Temps de jeu
              </h2>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {review.mostMinutes && (
                <p className="text-sm text-white">
                  Plus utilisé :{" "}
                  <span className="text-[var(--turf-bright)]">
                    {review.mostMinutes.name}
                  </span>{" "}
                  ({formatMinutes(review.mostMinutes.minutes)})
                </p>
              )}
              {review.leastMinutes && (
                <p className="text-sm text-white">
                  À faire jouer :{" "}
                  <span className="text-sky-200">{review.leastMinutes.name}</span>{" "}
                  ({formatMinutes(review.leastMinutes.minutes)})
                </p>
              )}
            </div>
          </section>

          {(review.yellowLeaders.length > 0 ||
            review.suspendedCount > 0 ||
            review.injuredCount > 0) && (
            <section className="surface-card space-y-3 p-4">
              <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
                Discipline & absences
              </h2>
              <p className="text-sm text-[var(--mist)]">
                {review.suspendedCount} suspendu
                {review.suspendedCount !== 1 ? "s" : ""} · {review.injuredCount}{" "}
                blessé{review.injuredCount !== 1 ? "s" : ""}
              </p>
              {review.yellowLeaders.length > 0 && (
                <ul className="space-y-1.5">
                  {review.yellowLeaders.map((s) => (
                    <li
                      key={`y-${s.jersey}-${s.name}`}
                      className="flex justify-between gap-2 text-sm text-yellow-100"
                    >
                      <span className="truncate">
                        N°{s.jersey} {s.name}
                      </span>
                      <span className="font-mono">{s.yellow} J</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {review.tasksTotal > 0 && (
            <section className="surface-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
                  Objectifs de saison
                </h2>
                <Link
                  href="/objectifs"
                  className="text-xs font-semibold text-[var(--turf-bright)]"
                >
                  Gérer
                </Link>
              </div>
              <p className="text-sm text-[var(--mist)]">
                {review.tasksDone}/{review.tasksTotal} atteint
                {review.tasksDone !== 1 ? "s" : ""}
              </p>
              <ul className="space-y-2">
                {review.tasks.map((t) => (
                  <li key={t.title} className="text-sm">
                    <span
                      className={
                        t.done
                          ? "text-[var(--mist)] line-through"
                          : "text-white"
                      }
                    >
                      {t.done ? "✅ " : "⬜ "}
                      {t.title}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="surface-card space-y-3 p-4">
            <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
              Tous les résultats
            </h2>
            <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {review.matches.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--ink)]/40 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 truncate text-white">
                    vs {m.opponent}
                  </span>
                  <span
                    className={`shrink-0 font-mono font-semibold ${
                      m.result === "W"
                        ? "text-[var(--turf-bright)]"
                        : m.result === "L"
                          ? "text-red-200"
                          : "text-[var(--mist)]"
                    }`}
                  >
                    {m.home_score}-{m.away_score}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
