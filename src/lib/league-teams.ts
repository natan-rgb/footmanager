import { DEFAULT_OPPONENT_KIT_COLOR } from "@/lib/kit-colors";
import { unhideLeagueTeam } from "@/lib/league-hidden";
import {
  normalizeTeamKey,
  POINTS_PER_DRAW,
  POINTS_PER_WIN,
} from "@/lib/standings";
import { supabase } from "@/lib/supabase/client";

type MatchScoreRow = {
  opponent: string | null;
  home_score: number | null;
  away_score: number | null;
  opponent_kit_color: string | null;
};

function aggregateOpponentStats(
  matches: MatchScoreRow[],
  opponentKey: string,
): {
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  kitColor: string | null;
} {
  let won = 0;
  let drawn = 0;
  let lost = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let kitColor: string | null = null;

  for (const match of matches) {
    const name = (match.opponent ?? "").trim();
    if (!name || normalizeTeamKey(name) !== opponentKey) continue;
    if (match.home_score === null || match.away_score === null) continue;

    const gf = match.away_score;
    const ga = match.home_score;
    goalsFor += gf;
    goalsAgainst += ga;
    if (gf > ga) won += 1;
    else if (gf < ga) lost += 1;
    else drawn += 1;

    if (!kitColor && match.opponent_kit_color) {
      kitColor = match.opponent_kit_color;
    }
  }

  return {
    won,
    drawn,
    lost,
    goalsFor,
    goalsAgainst,
    points: won * POINTS_PER_WIN + drawn * POINTS_PER_DRAW,
    kitColor,
  };
}

/**
 * Si l'adversaire n'est pas encore en ligue, l'ajoute avec les stats
 * cumulées de tous les matchs déjà joués contre lui.
 * À appeler après l'enregistrement du score en base.
 */
export async function ensureLeagueTeamFromMatchOpponent(opts: {
  opponentName: string;
  opponentKitColor?: string | null;
}): Promise<string | null> {
  const name = opts.opponentName.trim();
  if (!name) return null;

  const key = normalizeTeamKey(name);
  unhideLeagueTeam(name);

  const { data: existing, error: existingErr } = await supabase
    .from("league_teams")
    .select("id")
    .ilike("name", name)
    .maybeSingle();

  if (existingErr) return existingErr.message;
  if (existing?.id) return null;

  const { data: matches, error: matchesErr } = await supabase
    .from("match_sheets")
    .select("opponent, home_score, away_score, opponent_kit_color")
    .not("home_score", "is", null)
    .not("away_score", "is", null);

  if (matchesErr) return matchesErr.message;

  const rows = ((matches as MatchScoreRow[]) ?? []).filter(
    (m) => normalizeTeamKey(m.opponent ?? "") === key,
  );
  if (rows.length === 0) return null;

  const stats = aggregateOpponentStats(rows, key);
  const { error: insertErr } = await supabase.from("league_teams").insert({
    name,
    kit_color:
      opts.opponentKitColor ||
      stats.kitColor ||
      DEFAULT_OPPONENT_KIT_COLOR,
    won: stats.won,
    drawn: stats.drawn,
    lost: stats.lost,
    goals_for: stats.goalsFor,
    goals_against: stats.goalsAgainst,
    points: stats.points,
  });

  if (insertErr) {
    if (/unique|duplicate/i.test(insertErr.message)) return null;
    return insertErr.message;
  }

  return null;
}
