import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import type { SeasonObjective, SeasonObjectiveMetric } from "@/lib/types";

export const OBJECTIVE_METRIC_LABELS: Record<SeasonObjectiveMetric, string> = {
  team_goals: "Buts marqués (matchs)",
  team_wins: "Victoires",
  team_points: "Points (3 / 1 / 0)",
  clean_sheets: "Clean sheets",
  squad_goals: "Buts cumulés effectif",
  player_goals: "Buts d’un joueur",
};

export const OBJECTIVE_METRICS: SeasonObjectiveMetric[] = [
  "team_goals",
  "team_wins",
  "team_points",
  "clean_sheets",
  "squad_goals",
  "player_goals",
];

export type SeasonStatsSnapshot = {
  teamGoals: number;
  teamWins: number;
  teamPoints: number;
  cleanSheets: number;
  squadGoals: number;
  /** playerId → goals */
  playerGoals: Map<string, number>;
  playedMatches: number;
};

export function isLinkedObjective(
  item: Pick<SeasonObjective, "metric" | "target">,
): boolean {
  return Boolean(item.metric && item.target != null && item.target > 0);
}

export function buildLinkedTitle(options: {
  metric: SeasonObjectiveMetric;
  target: number;
  playerName?: string;
}): string {
  const { metric, target, playerName } = options;
  switch (metric) {
    case "team_goals":
      return `Marquer ${target} but${target > 1 ? "s" : ""} cette saison`;
    case "team_wins":
      return `Gagner ${target} match${target > 1 ? "s" : ""}`;
    case "team_points":
      return `Atteindre ${target} point${target > 1 ? "s" : ""}`;
    case "clean_sheets":
      return `${target} clean sheet${target > 1 ? "s" : ""}`;
    case "squad_goals":
      return `${target} but${target > 1 ? "s" : ""} cumulés dans l’effectif`;
    case "player_goals":
      return `${playerName?.trim() || "Joueur"} : ${target} but${target > 1 ? "s" : ""}`;
    default:
      return `Objectif ${target}`;
  }
}

export async function fetchSeasonStatsSnapshot(): Promise<{
  stats: SeasonStatsSnapshot;
  error: string | null;
}> {
  const empty: SeasonStatsSnapshot = {
    teamGoals: 0,
    teamWins: 0,
    teamPoints: 0,
    cleanSheets: 0,
    squadGoals: 0,
    playerGoals: new Map(),
    playedMatches: 0,
  };

  const [{ data: matches, error: matchErr }, { data: players, error: playerErr }] =
    await Promise.all([
      supabase
        .from("match_sheets")
        .select("home_score, away_score")
        .not("home_score", "is", null)
        .not("away_score", "is", null),
      supabase.from("players").select("id, goals"),
    ]);

  if (matchErr) return { stats: empty, error: matchErr.message };
  if (playerErr) return { stats: empty, error: playerErr.message };

  let teamGoals = 0;
  let teamWins = 0;
  let teamPoints = 0;
  let cleanSheets = 0;

  for (const m of matches ?? []) {
    const home = Number(m.home_score) || 0;
    const away = Number(m.away_score) || 0;
    teamGoals += home;
    if (home > away) {
      teamWins += 1;
      teamPoints += 3;
    } else if (home === away) {
      teamPoints += 1;
    }
    if (away === 0) cleanSheets += 1;
  }

  const playerGoals = new Map<string, number>();
  let squadGoals = 0;
  for (const p of players ?? []) {
    const g = Number(p.goals) || 0;
    playerGoals.set(p.id as string, g);
    squadGoals += g;
  }

  return {
    stats: {
      teamGoals,
      teamWins,
      teamPoints,
      cleanSheets,
      squadGoals,
      playerGoals,
      playedMatches: (matches ?? []).length,
    },
    error: null,
  };
}

export function currentValueForObjective(
  item: Pick<SeasonObjective, "metric" | "player_id">,
  stats: SeasonStatsSnapshot,
): number | null {
  if (!item.metric) return null;
  switch (item.metric) {
    case "team_goals":
      return stats.teamGoals;
    case "team_wins":
      return stats.teamWins;
    case "team_points":
      return stats.teamPoints;
    case "clean_sheets":
      return stats.cleanSheets;
    case "squad_goals":
      return stats.squadGoals;
    case "player_goals":
      if (!item.player_id) return 0;
      return stats.playerGoals.get(item.player_id) ?? 0;
    default:
      return null;
  }
}

/** Met à jour `done` en base pour les objectifs liés aux stats. */
export async function syncLinkedObjectivesDone(
  items: SeasonObjective[],
  stats: SeasonStatsSnapshot,
): Promise<{ items: SeasonObjective[]; error: string | null }> {
  const next = items.map((item) => {
    if (!isLinkedObjective(item)) return item;
    const current = currentValueForObjective(item, stats) ?? 0;
    const done = current >= (item.target ?? 0);
    if (done === item.done) return item;
    return { ...item, done };
  });

  const toUpdate = next.filter((item, i) => item.done !== items[i]?.done);
  if (toUpdate.length === 0) return { items, error: null };

  const now = new Date().toISOString();
  for (const item of toUpdate) {
    const { error } = await supabase
      .from("season_objectives")
      .update({ done: item.done, updated_at: now })
      .eq("id", item.id);
    if (error) return { items: next, error: error.message };
  }

  return { items: next, error: null };
}

export async function loadObjectivesWithStats(): Promise<{
  items: SeasonObjective[];
  stats: SeasonStatsSnapshot;
  teamName: string;
  error: string | null;
}> {
  const profile = await fetchTeamProfile();
  const [{ data, error: objErr }, { stats, error: statsErr }] =
    await Promise.all([
      supabase
        .from("season_objectives")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      fetchSeasonStatsSnapshot(),
    ]);

  if (objErr) {
    return {
      items: [],
      stats,
      teamName: profile.name,
      error: objErr.message,
    };
  }
  if (statsErr) {
    return {
      items: (data as SeasonObjective[]) ?? [],
      stats,
      teamName: profile.name,
      error: statsErr,
    };
  }

  const raw = (data as SeasonObjective[]) ?? [];
  const synced = await syncLinkedObjectivesDone(raw, stats);
  return {
    items: synced.items,
    stats,
    teamName: profile.name,
    error: synced.error,
  };
}
