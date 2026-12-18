import {
  fetchPlayingTimeStats,
  formatMinutes,
  type PlayerPlayingTime,
} from "@/lib/playing-time";
import { isLinkedObjective } from "@/lib/season-objectives";
import { playerDisplayName } from "@/lib/player-profile";
import { computeWinStreaks } from "@/lib/streaks";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import type { MatchSheet, Player, SeasonObjective } from "@/lib/types";

export type SeasonMatchRow = {
  id: string;
  opponent: string;
  match_date: string | null;
  home_score: number;
  away_score: number;
  result: "W" | "D" | "L";
};

export type SeasonReview = {
  teamName: string;
  playedMatches: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  cleanSheets: number;
  winRate: number;
  /** Victoires d’affilée en cours (dernier match inclus). */
  currentWinStreak: number;
  /** Plus longue série de victoires de la saison. */
  bestWinStreak: number;
  bestWin: SeasonMatchRow | null;
  heaviestDefeat: SeasonMatchRow | null;
  recentForm: Array<"W" | "D" | "L">;
  topScorers: Array<{ name: string; goals: number; jersey: number }>;
  topAssisters: Array<{ name: string; assists: number; jersey: number }>;
  mostMinutes: PlayerPlayingTime | null;
  leastMinutes: PlayerPlayingTime | null;
  yellowLeaders: Array<{ name: string; yellow: number; jersey: number }>;
  suspendedCount: number;
  injuredCount: number;
  tasksDone: number;
  tasksTotal: number;
  tasks: Array<{
    title: string;
    done: boolean;
  }>;
  matches: SeasonMatchRow[];
};

function resultOf(home: number, away: number): "W" | "D" | "L" {
  if (home > away) return "W";
  if (home < away) return "L";
  return "D";
}

export async function fetchSeasonReview(): Promise<{
  review: SeasonReview | null;
  error: string | null;
}> {
  const profile = await fetchTeamProfile();

  const [
    { data: matchData, error: matchErr },
    { data: playerData, error: playerErr },
    timeStats,
    { data: taskData, error: taskErr },
  ] = await Promise.all([
    supabase
      .from("match_sheets")
      .select(
        "id, opponent, match_date, home_score, away_score, simulated_at, updated_at",
      )
      .not("home_score", "is", null)
      .not("away_score", "is", null)
      .order("match_date", { ascending: true, nullsFirst: false }),
    supabase.from("players").select("*").order("jersey_number"),
    fetchPlayingTimeStats(),
    supabase
      .from("season_objectives")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (matchErr) return { review: null, error: matchErr.message };
  if (playerErr) return { review: null, error: playerErr.message };
  if (timeStats.error) return { review: null, error: timeStats.error };
  if (taskErr) return { review: null, error: taskErr.message };

  const rawMatches = (matchData as MatchSheet[]) ?? [];
  const players = (playerData as Player[]) ?? [];

  const matches: SeasonMatchRow[] = rawMatches.map((m) => {
    const home = Number(m.home_score) || 0;
    const away = Number(m.away_score) || 0;
    return {
      id: m.id,
      opponent: m.opponent?.trim() || "Adversaire",
      match_date: m.match_date,
      home_score: home,
      away_score: away,
      result: resultOf(home, away),
    };
  });

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let cleanSheets = 0;
  let bestWin: SeasonMatchRow | null = null;
  let heaviestDefeat: SeasonMatchRow | null = null;

  for (const m of matches) {
    goalsFor += m.home_score;
    goalsAgainst += m.away_score;
    if (m.result === "W") wins += 1;
    else if (m.result === "D") draws += 1;
    else losses += 1;
    if (m.away_score === 0) cleanSheets += 1;

    const margin = m.home_score - m.away_score;
    if (m.result === "W") {
      const bestMargin = bestWin
        ? bestWin.home_score - bestWin.away_score
        : -1;
      if (margin > bestMargin) bestWin = m;
    }
    if (m.result === "L") {
      const worstMargin = heaviestDefeat
        ? heaviestDefeat.home_score - heaviestDefeat.away_score
        : 1;
      if (margin < worstMargin) heaviestDefeat = m;
    }
  }

  const points = wins * 3 + draws;
  const playedMatches = matches.length;
  const winRate =
    playedMatches === 0 ? 0 : Math.round((wins / playedMatches) * 100);

  const recentForm = matches
    .slice()
    .reverse()
    .slice(0, 5)
    .map((m) => m.result)
    .reverse();

  const { current: currentWinStreak, best: bestWinStreak } = computeWinStreaks(
    matches.map((m) => m.result),
  );

  const topScorers = [...players]
    .filter((p) => (p.goals ?? 0) > 0)
    .sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0))
    .slice(0, 5)
    .map((p) => ({
      name: playerDisplayName(p),
      goals: p.goals ?? 0,
      jersey: p.jersey_number,
    }));

  const topAssisters = [...players]
    .filter((p) => (p.assists ?? 0) > 0)
    .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0))
    .slice(0, 5)
    .map((p) => ({
      name: playerDisplayName(p),
      assists: p.assists ?? 0,
      jersey: p.jersey_number,
    }));

  const yellowLeaders = [...players]
    .filter((p) => (p.yellow_cards ?? 0) > 0)
    .sort((a, b) => (b.yellow_cards ?? 0) - (a.yellow_cards ?? 0))
    .slice(0, 5)
    .map((p) => ({
      name: playerDisplayName(p),
      yellow: p.yellow_cards ?? 0,
      jersey: p.jersey_number,
    }));

  const timePlayers = timeStats.players;
  const mostMinutes =
    timePlayers.length > 0
      ? [...timePlayers].sort((a, b) => b.minutes - a.minutes)[0] ?? null
      : null;
  const minMinutes = timePlayers[0]?.minutes ?? 0;
  const maxMinutes = mostMinutes?.minutes ?? 0;
  const leastMinutes =
    timePlayers.length > 0 && maxMinutes !== minMinutes
      ? timeStats.leastPlayed[0] ?? null
      : null;

  const suspendedCount = players.filter(
    (p) => (p.suspension_remaining_matches ?? 0) > 0,
  ).length;
  const injuredCount = players.filter(
    (p) => (p.injury_remaining_matches ?? 0) > 0,
  ).length;

  const tasks = ((taskData as SeasonObjective[]) ?? [])
    .filter((o) => !isLinkedObjective(o))
    .map((o) => ({
      title: o.title,
      done: o.done,
    }));

  return {
    review: {
      teamName: profile.name,
      playedMatches,
      wins,
      draws,
      losses,
      points,
      goalsFor,
      goalsAgainst,
      goalDiff: goalsFor - goalsAgainst,
      cleanSheets,
      winRate,
      currentWinStreak,
      bestWinStreak,
      bestWin,
      heaviestDefeat,
      recentForm,
      topScorers,
      topAssisters,
      mostMinutes: mostMinutes ?? null,
      leastMinutes: leastMinutes ?? null,
      yellowLeaders,
      suspendedCount,
      injuredCount,
      tasksDone: tasks.filter((o) => o.done).length,
      tasksTotal: tasks.length,
      tasks,
      matches,
    },
    error: null,
  };
}

export function buildSeasonReviewShareText(review: SeasonReview): string {
  const form = review.recentForm
    .map((r) => (r === "W" ? "V" : r === "D" ? "N" : "D"))
    .join("-");

  const lines = [
    `BILAN DE SAISON — ${review.teamName}`,
    "",
    `Matchs : ${review.playedMatches}`,
    `Bilan : ${review.wins}V ${review.draws}N ${review.losses}D · ${review.points} pts`,
    `Buts : ${review.goalsFor} pour / ${review.goalsAgainst} contre (${review.goalDiff >= 0 ? "+" : ""}${review.goalDiff})`,
    `Clean sheets : ${review.cleanSheets}`,
    `Taux de victoire : ${review.winRate}%`,
    form ? `Forme récente : ${form}` : null,
    review.currentWinStreak >= 2
      ? `Série en cours : ${review.currentWinStreak} victoires d’affilée`
      : null,
    review.bestWinStreak >= 2
      ? `Meilleure série : ${review.bestWinStreak} victoires d’affilée`
      : null,
    "",
  ];

  if (review.bestWin) {
    lines.push(
      `Plus large victoire : ${review.bestWin.home_score}-${review.bestWin.away_score} vs ${review.bestWin.opponent}`,
    );
  }
  if (review.heaviestDefeat) {
    lines.push(
      `Plus lourde défaite : ${review.heaviestDefeat.home_score}-${review.heaviestDefeat.away_score} vs ${review.heaviestDefeat.opponent}`,
    );
  }

  if (review.topScorers.length > 0) {
    lines.push("", "Buteurs");
    for (const s of review.topScorers) {
      lines.push(`• N°${s.jersey} ${s.name} — ${s.goals}`);
    }
  }

  if (review.topAssisters.length > 0) {
    lines.push("", "Passeurs");
    for (const s of review.topAssisters) {
      lines.push(`• N°${s.jersey} ${s.name} — ${s.assists}`);
    }
  }

  if (review.mostMinutes) {
    lines.push(
      "",
      `Plus de minutes : ${review.mostMinutes.name} (${formatMinutes(review.mostMinutes.minutes)})`,
    );
  }
  if (review.leastMinutes) {
    lines.push(
      `À faire jouer : ${review.leastMinutes.name} (${formatMinutes(review.leastMinutes.minutes)})`,
    );
  }

  if (review.tasksTotal > 0) {
    lines.push(
      "",
      `Objectifs : ${review.tasksDone}/${review.tasksTotal}`,
    );
    for (const t of review.tasks) {
      lines.push(`${t.done ? "✅" : "⬜"} ${t.title}`);
    }
  }

  lines.push("", "Partagé depuis FootManager");
  return lines.filter((l): l is string => l !== null).join("\n");
}
