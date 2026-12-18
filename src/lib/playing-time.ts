import {
  clampMatchDuration,
  DEFAULT_MATCH_DURATION_MINUTES,
} from "@/lib/match-duration";
import { supabase } from "@/lib/supabase/client";
import type {
  MatchFormat,
  MatchSheet,
  MatchSheetPlayer,
  Player,
  PlayerPosition,
  SimulationEvent,
} from "@/lib/types";

/** @deprecated préférer DEFAULT_MATCH_DURATION_MINUTES / durée du match */
export const MATCH_DURATION_MINUTES = DEFAULT_MATCH_DURATION_MINUTES;

export type PlayerPlayingTime = {
  playerId: string;
  name: string;
  jersey_number: number;
  position: PlayerPosition;
  /** Minutes cumulées sur tous les matchs joués */
  minutes: number;
  /** Matchs où le joueur a été sur le terrain (> 0 min) */
  appearances: number;
  /** Matchs commencés titulaire */
  starts: number;
  /** Matchs sur le banc sans entrer (0 min) */
  unusedBench: number;
  /**
   * Matchs terminés depuis la dernière apparition (> 0 min).
   * Égal au nombre de matchs joués si le joueur n’a jamais joué.
   */
  matchesSincePlay: number;
  /** Minutes sur les derniers matchs (fenêtre récente). */
  recentMinutes: number;
};

/** Nombre de matchs récents pour les pastilles rotation. */
export const ROTATION_RECENT_MATCHES = 5;

export type RotationAlert = {
  playerId: string;
  name: string;
  jersey_number: number;
  kind: "underplayed" | "overplayed";
  detail: string;
};

type SheetRow = Pick<
  MatchSheet,
  | "id"
  | "match_date"
  | "match_format"
  | "match_duration_minutes"
  | "home_score"
  | "away_score"
  | "simulation_events"
  | "simulated_at"
>;

type SelectionRow = Pick<
  MatchSheetPlayer,
  "match_sheet_id" | "player_id" | "role"
>;

function clampMinute(value: number, duration: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(duration, Math.floor(value)));
}

/**
 * Calcule les minutes jouées sur un match à partir de la feuille
 * (titulaires / remplaçants) et des événements (changements, rouge, blessure).
 */
export function computeMatchMinutes(options: {
  format: MatchFormat;
  durationMinutes?: number | null;
  selections: Array<{ player_id: string; role: "starter" | "substitute" }>;
  events: SimulationEvent[] | null | undefined;
}): Map<string, number> {
  const duration = clampMatchDuration(
    options.durationMinutes ?? DEFAULT_MATCH_DURATION_MINUTES[options.format],
    options.format,
  );
  const onPitch = new Map<string, number>(); // playerId -> enteredAt minute
  const totals = new Map<string, number>();

  function addMinutes(playerId: string, from: number, to: number) {
    const start = clampMinute(from, duration);
    const end = clampMinute(to, duration);
    if (end <= start) return;
    totals.set(playerId, (totals.get(playerId) ?? 0) + (end - start));
  }

  function takeOff(playerId: string, minute: number) {
    const entered = onPitch.get(playerId);
    if (entered === undefined) return;
    addMinutes(playerId, entered, minute);
    onPitch.delete(playerId);
  }

  function putOn(playerId: string, minute: number) {
    if (!playerId || onPitch.has(playerId)) return;
    onPitch.set(playerId, clampMinute(minute, duration));
  }

  for (const sel of options.selections) {
    if (sel.role === "starter") {
      onPitch.set(sel.player_id, 0);
    } else {
      // Banc : 0 min tant qu’il n’entre pas
      if (!totals.has(sel.player_id)) totals.set(sel.player_id, 0);
    }
  }

  const events = [...(options.events ?? [])].sort(
    (a, b) => a.minute - b.minute,
  );

  for (const event of events) {
    if (event.team === "away") continue;
    const minute = clampMinute(event.minute, duration);

    if (event.type === "sub") {
      if (event.playerId) takeOff(event.playerId, minute);
      if (event.replacementId) putOn(event.replacementId, minute);
      continue;
    }

    // Rouge / blessure : sorti du terrain
    if (
      (event.type === "red" || event.type === "injury") &&
      event.playerId
    ) {
      takeOff(event.playerId, minute);
    }
  }

  for (const [playerId, entered] of onPitch) {
    addMinutes(playerId, entered, duration);
  }

  return totals;
}

export async function fetchPlayingTimeStats(): Promise<{
  players: PlayerPlayingTime[];
  leastPlayed: PlayerPlayingTime[];
  playedMatches: number;
  error: string | null;
}> {
  const [{ data: playerData, error: playerErr }, { data: matchData, error: matchErr }] =
    await Promise.all([
      supabase.from("players").select("*").order("jersey_number"),
      supabase
        .from("match_sheets")
        .select(
          "id, match_date, match_format, match_duration_minutes, home_score, away_score, simulation_events, simulated_at",
        )
        .not("home_score", "is", null)
        .not("away_score", "is", null),
    ]);

  if (playerErr) {
    return {
      players: [],
      leastPlayed: [],
      playedMatches: 0,
      error: playerErr.message,
    };
  }
  if (matchErr) {
    return {
      players: [],
      leastPlayed: [],
      playedMatches: 0,
      error: matchErr.message,
    };
  }

  const roster = (playerData as Player[]) ?? [];
  const matches = (matchData as SheetRow[]) ?? [];
  const playedMatches = matches.length;

  const byPlayer = new Map<string, PlayerPlayingTime>();
  for (const p of roster) {
    byPlayer.set(p.id, {
      playerId: p.id,
      name: p.name,
      jersey_number: p.jersey_number,
      position: p.position,
      minutes: 0,
      appearances: 0,
      starts: 0,
      unusedBench: 0,
      matchesSincePlay: 0,
      recentMinutes: 0,
    });
  }

  if (matches.length === 0 || roster.length === 0) {
    const players = [...byPlayer.values()].sort(compareLeastPlayed);
    return {
      players,
      leastPlayed: players.slice(0, Math.min(5, players.length)),
      playedMatches,
      error: null,
    };
  }

  const matchIds = matches.map((m) => m.id);
  const { data: selData, error: selErr } = await supabase
    .from("match_sheet_players")
    .select("match_sheet_id, player_id, role")
    .in("match_sheet_id", matchIds);

  if (selErr) {
    return {
      players: [],
      leastPlayed: [],
      playedMatches,
      error: selErr.message,
    };
  }

  const selectionsByMatch = new Map<string, SelectionRow[]>();
  for (const row of (selData as SelectionRow[]) ?? []) {
    const list = selectionsByMatch.get(row.match_sheet_id) ?? [];
    list.push(row);
    selectionsByMatch.set(row.match_sheet_id, list);
  }

  const matchesSorted = [...matches].sort((a, b) => {
    const da = a.match_date || a.simulated_at || "";
    const db = b.match_date || b.simulated_at || "";
    if (da !== db) return da.localeCompare(db);
    return a.id.localeCompare(b.id);
  });

  /** Index du dernier match où le joueur a eu > 0 min (−1 = jamais) */
  const lastPlayIndex = new Map<string, number>();
  const recentFromIndex = Math.max(
    0,
    matchesSorted.length - ROTATION_RECENT_MATCHES,
  );

  matchesSorted.forEach((match, matchIndex) => {
    const format = (match.match_format ?? "11") as MatchFormat;
    const selections = selectionsByMatch.get(match.id) ?? [];
    const events = (match.simulation_events as SimulationEvent[]) ?? [];
    const minutesMap = computeMatchMinutes({
      format,
      durationMinutes: match.match_duration_minutes,
      selections,
      events,
    });

    const starterIds = new Set(
      selections.filter((s) => s.role === "starter").map((s) => s.player_id),
    );
    const onSheetIds = new Set(selections.map((s) => s.player_id));
    const inRecentWindow = matchIndex >= recentFromIndex;

    for (const playerId of onSheetIds) {
      const row = byPlayer.get(playerId);
      if (!row) continue;
      const mins = minutesMap.get(playerId) ?? 0;
      row.minutes += mins;
      if (inRecentWindow) row.recentMinutes += mins;
      if (mins > 0) {
        row.appearances += 1;
        lastPlayIndex.set(playerId, matchIndex);
      }
      if (starterIds.has(playerId)) row.starts += 1;
      if (mins === 0) row.unusedBench += 1;
    }
  });

  const lastMatchIndex = matchesSorted.length - 1;
  for (const row of byPlayer.values()) {
    const last = lastPlayIndex.get(row.playerId);
    row.matchesSincePlay =
      last === undefined ? playedMatches : lastMatchIndex - last;
  }

  const players = [...byPlayer.values()].sort(compareLeastPlayed);
  const leastPlayed = players.slice(0, Math.min(5, players.length));

  return { players, leastPlayed, playedMatches, error: null };
}

function compareLeastPlayed(a: PlayerPlayingTime, b: PlayerPlayingTime) {
  if (a.minutes !== b.minutes) return a.minutes - b.minutes;
  if (a.appearances !== b.appearances) return a.appearances - b.appearances;
  return a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
}

export function formatMinutes(total: number) {
  const mins = Math.max(0, Math.floor(total));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function minutesForRotation(p: PlayerPlayingTime) {
  // Fenêtre récente dès qu’il y a assez de matchs, sinon cumul saison
  return p.recentMinutes > 0 || p.matchesSincePlay > 0
    ? p.recentMinutes
    : p.minutes;
}

/**
 * Joueurs à mettre en avant (« À faire jouer ») :
 * les moins minutes récentes, tant qu’il y a un écart dans l’effectif.
 */
export function getNeedsPlayIds(
  players: PlayerPlayingTime[],
  limit = 5,
): Set<string> {
  if (players.length === 0) return new Set();
  const sorted = [...players].sort((a, b) => {
    const am = minutesForRotation(a);
    const bm = minutesForRotation(b);
    if (am !== bm) return am - bm;
    return compareLeastPlayed(a, b);
  });
  const min = minutesForRotation(sorted[0]!);
  const max = minutesForRotation(sorted[sorted.length - 1]!);
  // Tout le monde à égalité (ex. 0 match) → pas de badge
  if (max === min) return new Set();

  const n = Math.min(Math.max(1, limit), sorted.length);
  const cutoff = minutesForRotation(sorted[n - 1]!);
  return new Set(
    sorted
      .filter((p) => minutesForRotation(p) <= cutoff)
      .map((p) => p.playerId),
  );
}

/** Sans apparition depuis au moins `minMissed` matchs terminés. */
export function getUnderplayedIds(
  players: PlayerPlayingTime[],
  minMissed = 3,
): Set<string> {
  return new Set(
    players
      .filter((p) => p.matchesSincePlay >= minMissed)
      .map((p) => p.playerId),
  );
}

/**
 * Joueurs avec nettement plus de minutes récentes que la moyenne
 * (écart réel dans l’effectif sur la fenêtre récente).
 */
export function getOverplayedIds(
  players: PlayerPlayingTime[],
  limit = 4,
): Set<string> {
  const withMins = players.filter((p) => minutesForRotation(p) > 0);
  if (withMins.length < 2) return new Set();

  const avg =
    withMins.reduce((sum, p) => sum + minutesForRotation(p), 0) /
    withMins.length;
  const sorted = [...withMins].sort(
    (a, b) => minutesForRotation(b) - minutesForRotation(a),
  );
  const max = minutesForRotation(sorted[0]!);
  const min = minutesForRotation(sorted[sorted.length - 1]!);
  if (max <= min + 20 && max < avg * 1.25) return new Set();

  return new Set(
    sorted
      .filter((p) => minutesForRotation(p) >= avg * 1.3)
      .slice(0, Math.max(1, limit))
      .map((p) => p.playerId),
  );
}

/** Alertes rotation pour la feuille de match. */
export function buildRotationAlerts(
  players: PlayerPlayingTime[],
  options?: { minMissed?: number; overplayedLimit?: number },
): {
  underplayed: RotationAlert[];
  overplayed: RotationAlert[];
  underplayedIds: Set<string>;
  overplayedIds: Set<string>;
} {
  const minMissed = options?.minMissed ?? 3;
  const overplayedLimit = options?.overplayedLimit ?? 4;
  const underplayedIds = getUnderplayedIds(players, minMissed);
  const overplayedIds = getOverplayedIds(players, overplayedLimit);

  const underplayed = players
    .filter((p) => underplayedIds.has(p.playerId))
    .sort((a, b) => b.matchesSincePlay - a.matchesSincePlay || a.minutes - b.minutes)
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      jersey_number: p.jersey_number,
      kind: "underplayed" as const,
      detail:
        p.appearances === 0
          ? `Jamais entré (${p.matchesSincePlay} match${p.matchesSincePlay > 1 ? "s" : ""})`
          : `Sans match depuis ${p.matchesSincePlay}`,
    }));

  const overplayed = players
    .filter((p) => overplayedIds.has(p.playerId))
    .sort((a, b) => minutesForRotation(b) - minutesForRotation(a))
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      jersey_number: p.jersey_number,
      kind: "overplayed" as const,
      detail: `${formatMinutes(minutesForRotation(p))} (récent)`,
    }));

  return { underplayed, overplayed, underplayedIds, overplayedIds };
}
