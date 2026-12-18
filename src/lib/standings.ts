import type { MatchFormat, MatchSheet } from "@/lib/types";

export type StandingsFormat = MatchFormat | "all";

/** Points attribués pour une victoire. */
export const POINTS_PER_WIN = 4;
/** Points attribués pour un match nul. */
export const POINTS_PER_DRAW = 1;

export type StandingRow = {
  teamKey: string;
  name: string;
  isUserTeam: boolean;
  /** Id en base si l'équipe a été ajoutée / éditée dans la ligue */
  leagueTeamId: string | null;
  kitColor: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  /** Stats saisies manuellement (prioritaires sur les matchs) */
  manualStats: boolean;
};

export type LeagueTeamSeed = {
  id: string;
  name: string;
  kitColor?: string | null;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
};

export type MatchForStandings = Pick<
  MatchSheet,
  | "opponent"
  | "home_score"
  | "away_score"
  | "match_format"
  | "kit_color"
  | "opponent_kit_color"
  | "simulated_at"
>;

export function normalizeTeamKey(name: string) {
  return name.trim().toLowerCase();
}

function emptyRow(
  name: string,
  isUserTeam: boolean,
  kitColor: string | null,
  leagueTeamId: string | null = null,
): StandingRow {
  return {
    teamKey: normalizeTeamKey(name),
    name,
    isUserTeam,
    leagueTeamId,
    kitColor,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDiff: 0,
    points: 0,
    manualStats: false,
  };
}

function applyResult(
  row: StandingRow,
  goalsFor: number,
  goalsAgainst: number,
) {
  if (row.manualStats) return;
  row.played += 1;
  row.goalsFor += goalsFor;
  row.goalsAgainst += goalsAgainst;
  if (goalsFor > goalsAgainst) {
    row.won += 1;
    row.points += POINTS_PER_WIN;
  } else if (goalsFor < goalsAgainst) {
    row.lost += 1;
  } else {
    row.drawn += 1;
    row.points += POINTS_PER_DRAW;
  }
  row.goalDiff = row.goalsFor - row.goalsAgainst;
}

function applyManualStats(
  row: StandingRow,
  stats: Pick<
    LeagueTeamSeed,
    "won" | "drawn" | "lost" | "goalsFor" | "goalsAgainst" | "points"
  >,
) {
  row.manualStats = true;
  row.won = Math.max(0, stats.won);
  row.drawn = Math.max(0, stats.drawn);
  row.lost = Math.max(0, stats.lost);
  row.goalsFor = Math.max(0, stats.goalsFor);
  row.goalsAgainst = Math.max(0, stats.goalsAgainst);
  row.points = stats.points;
  row.played = row.won + row.drawn + row.lost;
  row.goalDiff = row.goalsFor - row.goalsAgainst;
}

function compareRows(a: StandingRow, b: StandingRow) {
  // Classement : points, puis matchs joués (pas l’ordre d’ajout)
  if (b.points !== a.points) return b.points - a.points;
  if (b.played !== a.played) return b.played - a.played;
  if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
  if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
  if (b.won !== a.won) return b.won - a.won;
  return a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
}

/** Classement : matchs + équipes ligue (stats manuelles prioritaires). */
export function buildStandings(
  matches: MatchForStandings[],
  userTeamName: string,
  userKitColor: string | null,
  format: StandingsFormat = "all",
  extraTeams: LeagueTeamSeed[] = [],
  hiddenTeamKeys: Iterable<string> = [],
): StandingRow[] {
  const clubName = userTeamName.trim() || "Mon équipe";
  const byKey = new Map<string, StandingRow>();
  const hidden = new Set(
    [...hiddenTeamKeys].map((k) => normalizeTeamKey(k)).filter(Boolean),
  );

  const ensure = (
    name: string,
    isUserTeam: boolean,
    kitColor: string | null,
    leagueTeamId: string | null = null,
  ) => {
    const key = normalizeTeamKey(name);
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.kitColor && kitColor) existing.kitColor = kitColor;
      if (isUserTeam) {
        existing.isUserTeam = true;
        existing.name = clubName;
      }
      if (!existing.leagueTeamId && leagueTeamId) {
        existing.leagueTeamId = leagueTeamId;
      }
      return existing;
    }
    const row = emptyRow(name, isUserTeam, kitColor, leagueTeamId);
    byKey.set(key, row);
    return row;
  };

  ensure(clubName, true, userKitColor);

  for (const team of extraTeams) {
    const name = team.name.trim();
    if (!name) continue;
    const key = normalizeTeamKey(name);
    if (hidden.has(key)) continue;
    // Stats manuelles de ton équipe (saisie en ligue) prioritaires sur les matchs
    if (key === normalizeTeamKey(clubName)) {
      const row = ensure(
        clubName,
        true,
        team.kitColor ?? userKitColor,
        team.id,
      );
      applyManualStats(row, team);
      continue;
    }
    const row = ensure(name, false, team.kitColor ?? null, team.id);
    applyManualStats(row, team);
  }

  for (const match of matches) {
    if (format !== "all" && match.match_format !== format) continue;
    if (match.home_score === null || match.away_score === null) continue;

    const opponent = (match.opponent ?? "").trim();
    if (!opponent) continue;

    // Équipe retirée de la ligue : n’apporte plus de points à personne
    const oppKey = normalizeTeamKey(opponent);
    if (hidden.has(oppKey)) continue;

    const home = match.home_score;
    const away = match.away_score;

    const userRow = ensure(
      clubName,
      true,
      match.kit_color ?? userKitColor,
    );
    applyResult(userRow, home, away);

    const oppRow = ensure(
      opponent,
      false,
      match.opponent_kit_color ?? null,
    );
    applyResult(oppRow, away, home);
  }

  return [...byKey.values()].sort(compareRows);
}

export function countStandingMatches(
  matches: MatchForStandings[],
  format: StandingsFormat = "all",
  hiddenTeamKeys: Iterable<string> = [],
) {
  const hidden = new Set(
    [...hiddenTeamKeys].map((k) => normalizeTeamKey(k)).filter(Boolean),
  );
  return matches.filter((match) => {
    if (format !== "all" && match.match_format !== format) return false;
    if (match.home_score === null || match.away_score === null) return false;
    const opponent = (match.opponent ?? "").trim();
    if (!opponent) return false;
    if (hidden.has(normalizeTeamKey(opponent))) return false;
    return true;
  }).length;
}

export function suggestedPoints(won: number, drawn: number) {
  return Math.max(0, won) * POINTS_PER_WIN + Math.max(0, drawn) * POINTS_PER_DRAW;
}

/** Matchs restants au total dans la saison (pas par équipe). */
export const DEFAULT_REMAINING_MATCHES = 26;

export type TitleRaceEntry = {
  teamKey: string;
  name: string;
  isUserTeam: boolean;
  points: number;
  /** Plafond optimiste : pts + tous les matchs restants gagnés (borne haute). */
  maxPoints: number;
  canWin: boolean;
};

export type TitleRaceResult = {
  remainingMatches: number;
  maxPointsPerMatch: number;
  maxPointsLeftInSeason: number;
  contenders: TitleRaceEntry[];
  eliminated: TitleRaceEntry[];
  /** Leader mathématiquement sacré (personne d’autre ne peut le rattraper). */
  titleClinchedBy: string | null;
};

/**
 * Qui peut encore finir champion avec `remainingMatches` matchs restants
 * **au total** dans la saison (pas par équipe).
 *
 * Borne haute : un poursuivant reste en course s’il pourrait encore atteindre
 * le leader en empochant l’équivalent de tous les matchs restants en victoires
 * (pts + N × 4 ≥ pts du leader). Le titre est acquis si même cette borne
 * ne suffit plus à aucun rivale.
 */
export function computeTitleRace(
  rows: StandingRow[],
  remainingMatches: number = DEFAULT_REMAINING_MATCHES,
): TitleRaceResult {
  const remaining = Math.max(0, Math.min(99, Math.floor(remainingMatches)));
  const maxPointsLeftInSeason = remaining * POINTS_PER_WIN;
  const leaderPoints = rows[0]?.points ?? 0;

  const entries: TitleRaceEntry[] = rows.map((row) => {
    const maxPoints = row.points + maxPointsLeftInSeason;
    return {
      teamKey: row.teamKey,
      name: row.name,
      isUserTeam: row.isUserTeam,
      points: row.points,
      maxPoints,
      canWin: maxPoints >= leaderPoints,
    };
  });

  const contenders = entries.filter((e) => e.canWin);
  const eliminated = entries.filter((e) => !e.canWin);

  const leader = rows[0] ?? null;
  let titleClinchedBy: string | null = null;
  if (leader && rows.length > 1) {
    const bestRivalCeiling = Math.max(
      ...rows.slice(1).map((r) => r.points + maxPointsLeftInSeason),
    );
    if (leader.points > bestRivalCeiling) {
      titleClinchedBy = leader.name;
    }
  } else if (leader && rows.length === 1) {
    titleClinchedBy = leader.name;
  }

  return {
    remainingMatches: remaining,
    maxPointsPerMatch: POINTS_PER_WIN,
    maxPointsLeftInSeason,
    contenders,
    eliminated,
    titleClinchedBy,
  };
}

/** Estime BP / BC / Pts à partir de V, N, D. */
export function statsFromResults(won: number, drawn: number, lost: number) {
  const w = Math.max(0, won);
  const d = Math.max(0, drawn);
  const l = Math.max(0, lost);
  return {
    goalsFor: 2 * w + d,
    goalsAgainst: 2 * l + d,
    points: POINTS_PER_WIN * w + POINTS_PER_DRAW * d,
  };
}
