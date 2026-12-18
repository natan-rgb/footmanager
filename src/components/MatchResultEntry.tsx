"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildGoalTimeline,
  buildMatchReportParentText,
  buildMatchResultSummaryText,
  formatGoalOrderLabel,
} from "@/lib/match-result-summary";
import { sharePreferWhatsApp, shareResultMessage } from "@/lib/share";
import { toastInfo, toastSuccess } from "@/lib/toast";
import type { Player, SimulationEvent } from "@/lib/types";

export type GoalEntry = {
  scorerName: string;
  assistName: string;
  /** Minute du but (saisie texte pour le champ) */
  minute: string;
};

export type AwayGoalEntry = {
  minute: string;
  scorerName: string;
};

/** But dans la liste chronologique (sans minute) — l’ordre = l’ordre des lignes. */
export type ChronoGoalEntry = {
  /** null tant que le coach n’a pas choisi l’équipe */
  team: "home" | "away" | null;
  scorerName: string;
  assistName: string;
};

export type GoalEntryMode = "minutes" | "order";

type MatchResultEntryProps = {
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  homeScore: number | null;
  awayScore: number | null;
  events: SimulationEvent[];
  recordedAt: string | null;
  squad: Player[];
  durationMinutes: number;
  matchDate?: string | null;
  venueLabel?: string | null;
  saving: boolean;
  canSave: boolean;
  blockedMessage?: string | null;
  onSave: (payload: {
    homeScore: number;
    awayScore: number;
    goals: GoalEntry[];
    awayGoals: AwayGoalEntry[];
    entryMode: GoalEntryMode;
    chronoGoals: ChronoGoalEntry[];
  }) => void;
};

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Résout un prénom / nom tapé vers un joueur de l'effectif. */
export function resolvePlayerByTypedName(
  typed: string,
  squad: Player[],
): Player | undefined {
  const q = normalizeName(typed);
  if (!q) return undefined;

  const exact = squad.filter((p) => normalizeName(p.name) === q);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return undefined;

  const starts = squad.filter((p) => normalizeName(p.name).startsWith(q));
  if (starts.length === 1) return starts[0];

  const firstWord = squad.filter((p) => {
    const first = normalizeName(p.name).split(" ")[0] ?? "";
    return first === q || first.startsWith(q);
  });
  if (firstWord.length === 1) return firstWord[0];

  return undefined;
}

function emptyGoals(count: number): GoalEntry[] {
  return Array.from({ length: Math.max(0, count) }, () => ({
    scorerName: "",
    assistName: "",
    minute: "",
  }));
}

function emptyAwayGoals(count: number): AwayGoalEntry[] {
  return Array.from({ length: Math.max(0, count) }, () => ({
    minute: "",
    scorerName: "",
  }));
}

function emptyChronoGoals(count: number): ChronoGoalEntry[] {
  return Array.from({ length: Math.max(0, count) }, () => ({
    team: null,
    scorerName: "",
    assistName: "",
  }));
}

function parseMinute(value: string, maxMinute: number): number | null {
  const raw = String(value).trim().replace("'", "");
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < 1 || rounded > maxMinute) return null;
  return rounded;
}

/** Vide = OK (optionnel) ; rempli mais invalide = erreur. */
function validateOptionalMinute(
  value: string,
  maxMinute: number,
): { ok: true; minute: number | null } | { ok: false } {
  const raw = String(value).trim();
  if (!raw) return { ok: true, minute: null };
  const minute = parseMinute(raw, maxMinute);
  if (minute === null) return { ok: false };
  return { ok: true, minute };
}

function goalsFromEvents(
  events: SimulationEvent[],
  homeScore: number,
): GoalEntry[] {
  const homeGoals = events
    .filter((e) => e.type === "goal" && e.team === "home")
    .slice()
    .sort(
      (a, b) =>
        (a.goalOrder ?? a.minute) - (b.goalOrder ?? b.minute) ||
        a.minute - b.minute,
    );
  const mapped = homeGoals.map((e) => ({
    scorerName: e.playerName ?? "",
    assistName: e.assistPlayerName ?? "",
    minute: e.goalOrder ? "" : e.minute ? String(e.minute) : "",
  }));
  if (mapped.length === homeScore) return mapped;
  if (mapped.length > homeScore) return mapped.slice(0, homeScore);
  return [...mapped, ...emptyGoals(homeScore - mapped.length)];
}

function awayGoalsFromEvents(
  events: SimulationEvent[],
  awayScore: number,
): AwayGoalEntry[] {
  const awayGoals = events
    .filter((e) => e.type === "goal" && e.team === "away")
    .slice()
    .sort(
      (a, b) =>
        (a.goalOrder ?? a.minute) - (b.goalOrder ?? b.minute) ||
        a.minute - b.minute,
    );
  const mapped = awayGoals.map((e) => ({
    minute: e.goalOrder ? "" : e.minute ? String(e.minute) : "",
    scorerName: e.playerName ?? "",
  }));
  if (mapped.length === awayScore) return mapped;
  if (mapped.length > awayScore) return mapped.slice(0, awayScore);
  return [...mapped, ...emptyAwayGoals(awayScore - mapped.length)];
}

/**
 * Recharge uniquement un ordre déjà dicté (goalOrder).
 * Ne reconstruit jamais un ordre à partir des minutes.
 */
function chronoFromEvents(
  events: SimulationEvent[],
  totalGoals: number,
): ChronoGoalEntry[] {
  const ordered = events
    .filter(
      (e) =>
        e.type === "goal" &&
        (e.team === "home" || e.team === "away") &&
        e.goalOrder != null,
    )
    .slice()
    .sort((a, b) => (a.goalOrder ?? 0) - (b.goalOrder ?? 0));

  if (ordered.length === 0) {
    return emptyChronoGoals(totalGoals);
  }

  const mapped: ChronoGoalEntry[] = ordered.map((e) => ({
    team: e.team as "home" | "away",
    scorerName: e.playerName ?? "",
    assistName: e.assistPlayerName ?? "",
  }));
  if (mapped.length === totalGoals) return mapped;
  if (mapped.length > totalGoals) return mapped.slice(0, totalGoals);
  return [...mapped, ...emptyChronoGoals(totalGoals - mapped.length)];
}

function detectEntryMode(events: SimulationEvent[]): GoalEntryMode {
  const goals = events.filter((e) => e.type === "goal");
  if (goals.length === 0) return "minutes";
  if (goals.some((e) => e.goalOrder != null)) return "order";
  return "minutes";
}

function validateHomeScorer(
  label: string,
  scorerTyped: string,
  assistTyped: string,
  squad: Player[],
): string | null {
  if (!scorerTyped) return `${label} : écris le prénom du buteur.`;
  const scorer = resolvePlayerByTypedName(scorerTyped, squad);
  if (!scorer) return `${label} : aucun joueur trouvé pour « ${scorerTyped} ».`;
  if (assistTyped) {
    const assist = resolvePlayerByTypedName(assistTyped, squad);
    if (!assist) {
      return `${label} : aucun passeur trouvé pour « ${assistTyped} ».`;
    }
    if (assist.id === scorer.id) {
      return `${label} : le buteur et le passeur doivent être différents.`;
    }
  }
  return null;
}

export function MatchResultEntry({
  homeName,
  awayName,
  homeColor,
  awayColor,
  homeScore,
  awayScore,
  events,
  recordedAt,
  squad,
  durationMinutes,
  matchDate = null,
  venueLabel = null,
  saving,
  canSave,
  blockedMessage,
  onSave,
}: MatchResultEntryProps) {
  const maxMinute = Math.max(20, Math.min(120, durationMinutes + 15));
  const hasSavedResult = homeScore !== null && awayScore !== null;
  const [home, setHome] = useState(String(homeScore ?? 0));
  const [away, setAway] = useState(String(awayScore ?? 0));
  const [entryMode, setEntryMode] = useState<GoalEntryMode>(() =>
    detectEntryMode(events),
  );
  const [goals, setGoals] = useState<GoalEntry[]>(() =>
    goalsFromEvents(events, homeScore ?? 0),
  );
  const [awayGoals, setAwayGoals] = useState<AwayGoalEntry[]>(() =>
    awayGoalsFromEvents(events, awayScore ?? 0),
  );
  const [chronoGoals, setChronoGoals] = useState<ChronoGoalEntry[]>(() =>
    chronoFromEvents(events, (homeScore ?? 0) + (awayScore ?? 0)),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    setHome(String(homeScore ?? 0));
    setAway(String(awayScore ?? 0));
    setEntryMode(detectEntryMode(events));
    setGoals(goalsFromEvents(events, homeScore ?? 0));
    setAwayGoals(awayGoalsFromEvents(events, awayScore ?? 0));
    setChronoGoals(
      chronoFromEvents(events, (homeScore ?? 0) + (awayScore ?? 0)),
    );
  }, [homeScore, awayScore, events, recordedAt]);

  const homeNum = Math.max(0, Math.min(99, Number(home) || 0));
  const awayNum = Math.max(0, Math.min(99, Number(away) || 0));
  const totalGoals = homeNum + awayNum;

  useEffect(() => {
    setGoals((prev) => {
      if (prev.length === homeNum) return prev;
      if (prev.length < homeNum) {
        return [...prev, ...emptyGoals(homeNum - prev.length)];
      }
      return prev.slice(0, homeNum);
    });
  }, [homeNum]);

  useEffect(() => {
    setAwayGoals((prev) => {
      if (prev.length === awayNum) return prev;
      if (prev.length < awayNum) {
        return [...prev, ...emptyAwayGoals(awayNum - prev.length)];
      }
      return prev.slice(0, awayNum);
    });
  }, [awayNum]);

  useEffect(() => {
    setChronoGoals((prev) => {
      if (prev.length === totalGoals) return prev;
      if (prev.length < totalGoals) {
        return [...prev, ...emptyChronoGoals(totalGoals - prev.length)];
      }
      return prev.slice(0, totalGoals);
    });
  }, [totalGoals]);

  const timeline = useMemo(() => buildGoalTimeline(events), [events]);
  const summaryText = useMemo(() => {
    if (!hasSavedResult || homeScore === null || awayScore === null) return null;
    return buildMatchResultSummaryText({
      homeName,
      awayName,
      homeScore,
      awayScore,
      events,
      durationMinutes,
    });
  }, [
    hasSavedResult,
    homeScore,
    awayScore,
    homeName,
    awayName,
    events,
    durationMinutes,
  ]);
  const reportText = useMemo(() => {
    if (!hasSavedResult || homeScore === null || awayScore === null) return null;
    return buildMatchReportParentText({
      homeName,
      awayName,
      homeScore,
      awayScore,
      events,
      durationMinutes,
      matchDate,
      venueLabel,
    });
  }, [
    hasSavedResult,
    homeScore,
    awayScore,
    homeName,
    awayName,
    events,
    durationMinutes,
    matchDate,
    venueLabel,
  ]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!canSave) {
      setFormError(blockedMessage ?? "Impossible d'enregistrer le résultat.");
      return;
    }

    if (entryMode === "order") {
      if (totalGoals > 0 && homeNum > 0 && squad.length === 0) {
        setFormError(
          "Place des joueurs sur la feuille pour enregistrer les buteurs.",
        );
        return;
      }

      const rows = chronoGoals.slice(0, totalGoals);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        const label = formatGoalOrderLabel(i + 1);
        if (row.team !== "home" && row.team !== "away") {
          setFormError(`${label} : choisis l’équipe (tu dictes l’ordre).`);
          return;
        }
      }

      const homeCount = rows.filter((r) => r.team === "home").length;
      const awayCount = rows.filter((r) => r.team === "away").length;
      if (homeCount !== homeNum || awayCount !== awayNum) {
        setFormError(
          `Tu as dicté ${homeCount} but(s) ${homeName} et ${awayCount} but(s) ${awayName}, mais le score est ${homeNum}-${awayNum}. Corrige l’équipe sur chaque ligne.`,
        );
        return;
      }

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        const label = formatGoalOrderLabel(i + 1);
        if (row.team === "home") {
          const err = validateHomeScorer(
            label,
            row.scorerName.trim(),
            row.assistName.trim(),
            squad,
          );
          if (err) {
            setFormError(err);
            return;
          }
        }
      }

      onSave({
        homeScore: homeNum,
        awayScore: awayNum,
        goals: [],
        awayGoals: [],
        entryMode: "order",
        chronoGoals: rows,
      });
      return;
    }

    if (homeNum > 0) {
      if (squad.length === 0) {
        setFormError(
          "Place des joueurs sur la feuille pour enregistrer les buteurs.",
        );
        return;
      }

      for (let i = 0; i < homeNum; i++) {
        const entry = goals[i];
        const minuteCheck = validateOptionalMinute(
          entry?.minute ?? "",
          maxMinute,
        );
        if (!minuteCheck.ok) {
          setFormError(
            `But ${i + 1} (${homeName}) : minute invalide (1–${maxMinute}, ou laisse vide).`,
          );
          return;
        }

        const err = validateHomeScorer(
          `But ${i + 1}`,
          entry?.scorerName.trim() ?? "",
          entry?.assistName.trim() ?? "",
          squad,
        );
        if (err) {
          setFormError(err);
          return;
        }
      }
    }

    for (let i = 0; i < awayNum; i++) {
      const entry = awayGoals[i];
      const minuteCheck = validateOptionalMinute(
        entry?.minute ?? "",
        maxMinute,
      );
      if (!minuteCheck.ok) {
        setFormError(
          `But ${i + 1} (${awayName}) : minute invalide (1–${maxMinute}, ou laisse vide).`,
        );
        return;
      }
    }

    onSave({
      homeScore: homeNum,
      awayScore: awayNum,
      goals: goals.slice(0, homeNum).map((g) => {
        const parsed = parseMinute(g.minute, maxMinute);
        return { ...g, minute: parsed !== null ? String(parsed) : "" };
      }),
      awayGoals: awayGoals.slice(0, awayNum).map((g) => {
        const parsed = parseMinute(g.minute, maxMinute);
        return { ...g, minute: parsed !== null ? String(parsed) : "" };
      }),
      entryMode: "minutes",
      chronoGoals: [],
    });
  }

  return (
    <section className="panel space-y-3.5 sm:space-y-4">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-xl tracking-wide text-white sm:text-2xl">
          Résultat
        </h2>
        <p className="hidden text-sm text-[var(--mist)] sm:block">
          Entre le score, puis les buts avec minutes, ou dicte toi-même
          l’ordre (1er but, 2e but…) — rien n’est inventé.
        </p>
      </div>

      {!canSave && blockedMessage && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          {blockedMessage}
        </p>
      )}

      <div className="flex items-center justify-center gap-4 rounded-2xl border border-[var(--line)] bg-[var(--ink)] px-4 py-5 sm:gap-8">
        <div className="min-w-0 flex-1 text-right">
          <p className="truncate font-[family-name:var(--font-display)] text-xl uppercase text-white sm:text-2xl">
            {homeName}
          </p>
          <span
            className="mt-2 inline-block h-3 w-10 rounded-full border border-white/30"
            style={{ backgroundColor: homeColor }}
          />
        </div>
        <p className="font-[family-name:var(--font-display)] text-4xl tracking-wide text-[var(--turf-bright)] sm:text-5xl">
          {hasSavedResult ? homeScore : "—"}
          <span className="mx-2 text-white/40">-</span>
          {hasSavedResult ? awayScore : "—"}
        </p>
        <div className="min-w-0 flex-1 text-left">
          <p className="truncate font-[family-name:var(--font-display)] text-xl uppercase text-white sm:text-2xl">
            {awayName}
          </p>
          <span
            className="mt-2 inline-block h-3 w-10 rounded-full border border-white/30"
            style={{ backgroundColor: awayColor }}
          />
        </div>
      </div>

      {recordedAt && (
        <p className="text-center text-xs text-[var(--mist)]">
          Enregistré le{" "}
          {new Date(recordedAt).toLocaleString("fr-FR", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
          {recordedAt && hasSavedResult
            ? " · modifier le score n’ajoute pas les buts une 2e fois au cumul"
            : ""}
        </p>
      )}

      {summaryText && reportText && (
        <div className="space-y-3 rounded-2xl border border-[var(--turf-bright)]/25 bg-[var(--turf)]/10 p-4">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
              Compte rendu
            </h3>
            <p className="text-sm text-[var(--mist)]">
              {homeName} {homeScore}-{awayScore} {awayName}
              {" · "}
              {homeScore! > awayScore!
                ? "Victoire"
                : homeScore! < awayScore!
                  ? "Défaite"
                  : "Match nul"}
              {" — un tap pour les parents"}
            </p>
          </div>
          <button
            type="button"
            disabled={sharing}
            onClick={() => {
              void (async () => {
                setSharing(true);
                const result = await sharePreferWhatsApp({
                  title: `Compte rendu · ${homeName} ${homeScore}-${awayScore} ${awayName}`,
                  text: reportText,
                });
                const message = shareResultMessage(result);
                if (message) toastSuccess(message);
                else if (result === "unavailable") toastInfo("Partage indisponible sur cet appareil.");
                setSharing(false);
              })();
            }}
            className="tap-scale flex min-h-14 w-full items-center justify-center rounded-xl bg-[#25D366] text-base font-bold text-[#0b1a10] disabled:opacity-40"
          >
            {sharing ? "Préparation…" : "Compte rendu WhatsApp"}
          </button>
          {timeline.length > 0 ? (
            <ul className="space-y-1.5">
              {timeline.map((row, index) => (
                <li
                  key={`${row.whenLabel}-${row.team}-${index}`}
                  className="flex items-baseline gap-3 text-sm"
                >
                  <span className="w-[4.5rem] shrink-0 font-mono text-[var(--turf-bright)]">
                    {row.whenLabel}
                  </span>
                  <span
                    className={
                      row.team === "home" ? "text-white" : "text-amber-100"
                    }
                  >
                    {row.team === "home"
                      ? row.scorer
                        ? row.assist
                          ? `${row.scorer} (passe de ${row.assist})`
                          : row.scorer
                        : "But"
                      : row.scorer || "But adversaire"}
                  </span>
                  <span className="ml-auto shrink-0 font-mono text-[var(--mist)]">
                    {row.homeAfter}-{row.awayAfter}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--mist)]">
              Score enregistré — ajoute les buts pour le détail.
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Buts {homeName}
            </span>
            <input
              type="number"
              min={0}
              max={99}
              inputMode="numeric"
              value={home}
              onChange={(e) => setHome(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-center font-[family-name:var(--font-display)] text-2xl text-white outline-none focus:border-[var(--turf-bright)]"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Buts {awayName}
            </span>
            <input
              type="number"
              min={0}
              max={99}
              inputMode="numeric"
              value={away}
              onChange={(e) => setAway(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-center font-[family-name:var(--font-display)] text-2xl text-white outline-none focus:border-[var(--turf-bright)]"
            />
          </label>
        </div>

        {totalGoals > 0 && (
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--ink)]/60 p-1"
            role="tablist"
            aria-label="Mode de saisie des buts"
          >
            <button
              type="button"
              role="tab"
              aria-selected={entryMode === "minutes"}
              onClick={() => setEntryMode("minutes")}
              className={`min-h-11 rounded-lg px-2 text-sm font-semibold transition ${
                entryMode === "minutes"
                  ? "bg-[var(--turf)] text-white"
                  : "text-[var(--mist)]"
              }`}
            >
              Avec minutes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={entryMode === "order"}
              onClick={() => {
                setEntryMode("order");
                // Ne pas reconstruire un ordre à partir des minutes : lignes vides à dicter
                setChronoGoals((prev) => {
                  const hasDictated = prev.some(
                    (g) => g.team !== null && (g.scorerName.trim() || g.team === "away"),
                  );
                  if (hasDictated && prev.length === totalGoals) return prev;
                  return emptyChronoGoals(totalGoals);
                });
              }}
              className={`min-h-11 rounded-lg px-2 text-sm font-semibold transition ${
                entryMode === "order"
                  ? "bg-[var(--turf)] text-white"
                  : "text-[var(--mist)]"
              }`}
            >
              Ordre (1er, 2e…)
            </button>
          </div>
        )}

        {entryMode === "order" && totalGoals > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Ordre des buts (dicté par toi)
            </h3>
            <p className="text-xs text-[var(--mist)]">
              Ligne 1 = 1er but, ligne 2 = 2e but, etc. Tu choisis l’équipe et
              le buteur sur chaque ligne — aucun ordre n’est deviné.
            </p>
            {homeNum > 0 && squad.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--line)] px-3 py-4 text-sm text-[var(--mist)]">
                Place des joueurs sur la feuille pour pouvoir saisir les
                buteurs.
              </p>
            ) : (
              <ul className="space-y-2">
                {chronoGoals.slice(0, totalGoals).map((goal, index) => (
                  <li
                    key={`chrono-${index}`}
                    className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--ink)]/50 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-[family-name:var(--font-display)] text-base text-[var(--turf-bright)]">
                        {formatGoalOrderLabel(index + 1)}
                      </span>
                      <div className="ml-auto grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setChronoGoals((prev) =>
                              prev.map((g, i) =>
                                i === index ? { ...g, team: "home" } : g,
                              ),
                            )
                          }
                          className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold ${
                            goal.team === "home"
                              ? "bg-[var(--turf)] text-white"
                              : "border border-[var(--line)] text-[var(--mist)]"
                          }`}
                        >
                          {homeName}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setChronoGoals((prev) =>
                              prev.map((g, i) =>
                                i === index
                                  ? { ...g, team: "away", assistName: "" }
                                  : g,
                              ),
                            )
                          }
                          className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold ${
                            goal.team === "away"
                              ? "bg-amber-600/80 text-white"
                              : "border border-[var(--line)] text-[var(--mist)]"
                          }`}
                        >
                          {awayName}
                        </button>
                      </div>
                    </div>
                    {goal.team === "home" ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                            Buteur
                          </span>
                          <input
                            required
                            value={goal.scorerName}
                            onChange={(e) => {
                              const scorerName = e.target.value;
                              setChronoGoals((prev) =>
                                prev.map((g, i) =>
                                  i === index ? { ...g, scorerName } : g,
                                ),
                              );
                            }}
                            placeholder="Ex. keewan"
                            autoComplete="off"
                            autoCorrect="off"
                            spellCheck={false}
                            className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                            Passeur (optionnel)
                          </span>
                          <input
                            value={goal.assistName}
                            onChange={(e) => {
                              const assistName = e.target.value;
                              setChronoGoals((prev) =>
                                prev.map((g, i) =>
                                  i === index ? { ...g, assistName } : g,
                                ),
                              );
                            }}
                            placeholder="Ex. fabian"
                            autoComplete="off"
                            autoCorrect="off"
                            spellCheck={false}
                            className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                          />
                        </label>
                      </div>
                    ) : goal.team === "away" ? (
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                          Buteur adversaire (optionnel)
                        </span>
                        <input
                          value={goal.scorerName}
                          onChange={(e) => {
                            const scorerName = e.target.value;
                            setChronoGoals((prev) =>
                              prev.map((g, i) =>
                                i === index ? { ...g, scorerName } : g,
                              ),
                            );
                          }}
                          placeholder="Nom libre"
                          autoComplete="off"
                          className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                        />
                      </label>
                    ) : (
                      <p className="text-xs text-amber-100">
                        Choisis d’abord quelle équipe a marqué ce but.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {entryMode === "minutes" && homeNum > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Buts {homeName} — buteur (+ minute optionnelle)
            </h3>
            {squad.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--line)] px-3 py-4 text-sm text-[var(--mist)]">
                Place des joueurs sur la feuille pour pouvoir saisir les
                buteurs.
              </p>
            ) : (
              <ul className="space-y-2">
                {goals.map((goal, index) => (
                  <li
                    key={`goal-${index}`}
                    className="grid gap-2 rounded-lg border border-[var(--line)] bg-[var(--ink)]/50 p-3 sm:grid-cols-[auto_4.5rem_1fr_1fr] sm:items-end"
                  >
                    <span className="font-[family-name:var(--font-display)] text-lg text-[var(--turf-bright)] sm:pb-2">
                      {index + 1}
                    </span>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                        Minute
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={maxMinute}
                        value={goal.minute}
                        onChange={(e) => {
                          const minute = e.target.value;
                          setGoals((prev) =>
                            prev.map((g, i) =>
                              i === index ? { ...g, minute } : g,
                            ),
                          );
                        }}
                        placeholder="—"
                        className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-2 py-2 text-center font-mono text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                        Prénom du buteur
                      </span>
                      <input
                        required
                        value={goal.scorerName}
                        onChange={(e) => {
                          const scorerName = e.target.value;
                          setGoals((prev) =>
                            prev.map((g, i) =>
                              i === index ? { ...g, scorerName } : g,
                            ),
                          );
                        }}
                        placeholder="Ex. keewan"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                        Passeur (optionnel)
                      </span>
                      <input
                        value={goal.assistName}
                        onChange={(e) => {
                          const assistName = e.target.value;
                          setGoals((prev) =>
                            prev.map((g, i) =>
                              i === index ? { ...g, assistName } : g,
                            ),
                          );
                        }}
                        placeholder="Ex. fabian"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                      />
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {entryMode === "minutes" && awayNum > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Buts {awayName} — minute optionnelle
            </h3>
            <ul className="space-y-2">
              {awayGoals.map((goal, index) => (
                <li
                  key={`away-goal-${index}`}
                  className="grid gap-2 rounded-lg border border-[var(--line)] bg-[var(--ink)]/50 p-3 sm:grid-cols-[auto_4.5rem_1fr] sm:items-end"
                >
                  <span className="font-[family-name:var(--font-display)] text-lg text-amber-200 sm:pb-2">
                    {index + 1}
                  </span>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                      Minute
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={maxMinute}
                      value={goal.minute}
                      onChange={(e) => {
                        const minute = e.target.value;
                        setAwayGoals((prev) =>
                          prev.map((g, i) =>
                            i === index ? { ...g, minute } : g,
                          ),
                        );
                      }}
                      placeholder="—"
                      className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-2 py-2 text-center font-mono text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                      Buteur adversaire (optionnel)
                    </span>
                    <input
                      value={goal.scorerName}
                      onChange={(e) => {
                        const scorerName = e.target.value;
                        setAwayGoals((prev) =>
                          prev.map((g, i) =>
                            i === index ? { ...g, scorerName } : g,
                          ),
                        );
                      }}
                      placeholder="Nom libre"
                      autoComplete="off"
                      className="rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                    />
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(formError || (!canSave && blockedMessage)) && formError && (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={
            saving ||
            !canSave ||
            (homeNum > 0 && squad.length === 0)
          }
          className="rounded-lg bg-[var(--turf-bright)] px-4 py-2.5 text-sm font-bold text-[var(--ink)] transition hover:brightness-110 disabled:opacity-40"
        >
          {saving
            ? "Enregistrement…"
            : hasSavedResult
              ? "Mettre à jour le résultat"
              : "Enregistrer le résultat"}
        </button>
      </form>
    </section>
  );
}

/** Construit les événements de buts à partir de la saisie manuelle. */
export function buildManualResultEvents(options: {
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  goals: GoalEntry[];
  awayGoals?: AwayGoalEntry[];
  entryMode?: GoalEntryMode;
  chronoGoals?: ChronoGoalEntry[];
  playersById: Map<string, Player>;
  durationMinutes?: number;
}): SimulationEvent[] {
  const {
    homeName,
    awayName,
    homeScore,
    awayScore,
    goals,
    awayGoals = [],
    entryMode = "minutes",
    chronoGoals = [],
    playersById,
    durationMinutes = 80,
  } = options;
  const maxMinute = Math.max(20, Math.min(120, durationMinutes + 15));
  const squad = [...playersById.values()];
  const events: SimulationEvent[] = [];

  if (entryMode === "order") {
    const total = homeScore + awayScore;
    const rows = chronoGoals.slice(0, total);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.team !== "home" && row.team !== "away") continue;
      const order = i + 1;
      // minute = rang dicté uniquement (pas une vraie minute inventée)
      const minute = order;
      if (row.team === "home") {
        const scorer = resolvePlayerByTypedName(row.scorerName, squad);
        const assist = row.assistName.trim()
          ? resolvePlayerByTypedName(row.assistName, squad)
          : undefined;
        const scorerName = scorer?.name ?? row.scorerName.trim() ?? "Buteur";
        const assistText = assist ? ` (passe de ${assist.name})` : "";
        events.push({
          minute,
          goalOrder: order,
          type: "goal",
          team: "home",
          playerId: scorer?.id,
          playerName: scorerName,
          assistPlayerId: assist?.id,
          assistPlayerName: assist?.name,
          text: `${formatGoalOrderLabel(order)} — But pour ${homeName} : ${scorerName}${assistText} !`,
        });
      } else {
        const scorerName = row.scorerName.trim() || undefined;
        events.push({
          minute,
          goalOrder: order,
          type: "goal",
          team: "away",
          playerName: scorerName,
          text: scorerName
            ? `${formatGoalOrderLabel(order)} — But pour ${awayName} : ${scorerName}.`
            : `${formatGoalOrderLabel(order)} — But pour ${awayName}.`,
        });
      }
    }
    return events;
  }

  // Mode minutes : on ne trie que si tu as saisi les minutes.
  // Sans minute, on n’invente ni horaire ni ordre chronologique.
  const homeEvents: SimulationEvent[] = [];
  for (let i = 0; i < homeScore; i++) {
    const entry = goals[i];
    const parsed = parseMinute(entry?.minute ?? "", maxMinute);
    const scorer = entry
      ? resolvePlayerByTypedName(entry.scorerName, squad)
      : undefined;
    const assist =
      entry?.assistName.trim()
        ? resolvePlayerByTypedName(entry.assistName, squad)
        : undefined;
    const scorerName = scorer?.name ?? entry?.scorerName.trim() ?? "Buteur";
    const assistText = assist ? ` (passe de ${assist.name})` : "";
    homeEvents.push({
      minute: parsed ?? 0,
      type: "goal",
      team: "home",
      playerId: scorer?.id,
      playerName: scorerName,
      assistPlayerId: assist?.id,
      assistPlayerName: assist?.name,
      text: parsed
        ? `${parsed}' — But pour ${homeName} : ${scorerName}${assistText} !`
        : `But pour ${homeName} : ${scorerName}${assistText} !`,
    });
  }

  const awayEvents: SimulationEvent[] = [];
  for (let i = 0; i < awayScore; i++) {
    const entry = awayGoals[i];
    const parsed = parseMinute(entry?.minute ?? "", maxMinute);
    const scorerName = entry?.scorerName.trim() || undefined;
    awayEvents.push({
      minute: parsed ?? 0,
      type: "goal",
      team: "away",
      playerName: scorerName,
      text: parsed
        ? scorerName
          ? `${parsed}' — But pour ${awayName} : ${scorerName}.`
          : `${parsed}' — But pour ${awayName}.`
        : scorerName
          ? `But pour ${awayName} : ${scorerName}.`
          : `But pour ${awayName}.`,
    });
  }

  const all = [...homeEvents, ...awayEvents];
  const allHaveRealMinutes = [
    ...goals.slice(0, homeScore),
    ...awayGoals.slice(0, awayScore),
  ].every((g) => parseMinute(g?.minute ?? "", maxMinute) !== null);
  if (allHaveRealMinutes) {
    all.sort((a, b) => a.minute - b.minute);
  }
  return all;
}
