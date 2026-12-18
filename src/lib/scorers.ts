import { playerDisplayName } from "@/lib/player-profile";
import type { MatchFormat, Player, SimulationEvent } from "@/lib/types";

export type StatKind = "goals" | "assists";

export type StatRow = {
  playerId: string;
  name: string;
  jerseyNumber: number;
  position: Player["position"];
  value: number;
  matches: number;
  /** Ordre manuel à égalité (plus grand = mieux classé) */
  tiebreak: number;
};

/** @deprecated use StatRow */
export type ScorerRow = {
  playerId: string;
  name: string;
  jerseyNumber: number;
  position: Player["position"];
  goals: number;
  matches: number;
};

export type SheetLike = {
  id: string;
  match_format?: MatchFormat | string | null;
  simulation_events: SimulationEvent[] | null;
};

type SelectionLike = {
  match_sheet_id: string;
  player_id: string;
};

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

export type RankingFormat = MatchFormat | "all";

function sheetFormat(sheet: SheetLike): MatchFormat {
  return sheet.match_format === "5" ? "5" : "11";
}

/**
 * Classement stats du club :
 * - cumul des buts / passes sur tous les matchs simulés (ou filtrés 11 / 5)
 * - tous les joueurs de l'effectif actuel
 */
/** Classement carrière (cumul permanent sur le joueur — ne se réinitialise pas). */
export function buildCareerRanking(
  players: Player[],
  selections: SelectionLike[],
  sheets: SheetLike[],
  kind: StatKind = "goals",
): StatRow[] {
  const simulatedIds = new Set(sheets.map((s) => s.id));
  const matches = new Map<string, number>();
  for (const sel of selections) {
    if (!simulatedIds.has(sel.match_sheet_id)) continue;
    matches.set(sel.player_id, (matches.get(sel.player_id) ?? 0) + 1);
  }

  const rows: StatRow[] = players
    .map((player) => ({
      playerId: player.id,
      name: playerDisplayName(player),
      jerseyNumber: player.jersey_number,
      position: player.position,
      // Source de vérité = cumul fiche (saisie manuelle + matchs enregistrés).
      value: kind === "goals" ? (player.goals ?? 0) : (player.assists ?? 0),
      matches: matches.get(player.id) ?? 0,
      tiebreak: player.rank_tiebreak ?? 0,
    }))
    .filter((row) => row.value > 0);

  rows.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    if (b.matches !== a.matches) return b.matches - a.matches;
    // À égalité : ordre manuel (plus grand = mieux classé), puis nom.
    if (b.tiebreak !== a.tiebreak) return b.tiebreak - a.tiebreak;
    return a.name.localeCompare(b.name, "fr");
  });

  return rows;
}

export function buildStatRanking(
  players: Player[],
  sheets: SheetLike[],
  selections: SelectionLike[],
  format: RankingFormat = "all",
  kind: StatKind = "goals",
): StatRow[] {
  // Cumul permanent stocké sur le joueur (goals / assists).
  // Les filtres 11 / 5 ne changent que le compteur de matchs affiché.
  const filteredSheets =
    format === "all"
      ? sheets
      : sheets.filter((s) => sheetFormat(s) === format);

  return buildCareerRanking(players, selections, filteredSheets, kind);
}

export function buildScorersRanking(
  players: Player[],
  sheets: SheetLike[],
  selections: SelectionLike[],
  format: RankingFormat = "all",
): ScorerRow[] {
  return buildStatRanking(players, sheets, selections, format, "goals").map(
    (row) => ({
      playerId: row.playerId,
      name: row.name,
      jerseyNumber: row.jerseyNumber,
      position: row.position,
      goals: row.value,
      matches: row.matches,
    }),
  );
}

export function buildAssistsRanking(
  players: Player[],
  sheets: SheetLike[],
  selections: SelectionLike[],
  format: RankingFormat = "all",
): StatRow[] {
  return buildStatRanking(players, sheets, selections, format, "assists");
}

export function countSimulatedMatches(
  sheets: SheetLike[],
  format: RankingFormat,
): number {
  if (format === "all") return sheets.length;
  return sheets.filter((s) => sheetFormat(s) === format).length;
}

export type PlayerMatchStats = {
  goals: number;
  assists: number;
};

/** Buts + passes décisives (tous formats) pour l'affichage effectif. */
export function buildPlayerStatsMap(
  players: Player[],
  sheets: SheetLike[],
): Record<string, PlayerMatchStats> {
  const byId = new Map(players.map((p) => [p.id, p]));
  const byName = new Map(
    players.map((p) => [normalizeName(p.name), p] as const),
  );
  const map: Record<string, PlayerMatchStats> = {};
  for (const player of players) {
    map[player.id] = { goals: 0, assists: 0 };
  }

  function resolveClubPlayerId(
    playerId?: string,
    playerName?: string,
  ): string | null {
    if (playerId && byId.has(playerId)) return playerId;
    if (playerName) {
      const found = byName.get(normalizeName(playerName));
      if (found) return found.id;
    }
    return null;
  }

  for (const sheet of sheets) {
    for (const event of sheet.simulation_events ?? []) {
      if (event.type !== "goal" || event.team !== "home") continue;

      const scorerId = resolveClubPlayerId(event.playerId, event.playerName);
      if (scorerId && map[scorerId]) map[scorerId].goals += 1;

      const assistId = resolveClubPlayerId(
        event.assistPlayerId,
        event.assistPlayerName,
      );
      if (assistId && map[assistId]) map[assistId].assists += 1;
    }
  }

  return map;
}
