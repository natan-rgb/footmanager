export type MatchResult = "W" | "D" | "L";

export type WinStreaks = {
  /** Victoires d’affilée à la fin de la saison (0 si le dernier match n’est pas gagné). */
  current: number;
  /** Plus longue série de victoires sur la saison. */
  best: number;
};

/** Calcule la série en cours et la meilleure série à partir de résultats chronologiques. */
export function computeWinStreaks(
  results: ReadonlyArray<MatchResult>,
): WinStreaks {
  let best = 0;
  let run = 0;
  for (const r of results) {
    if (r === "W") {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return { current: run, best };
}

export function resultFromScores(
  homeScore: number | null | undefined,
  awayScore: number | null | undefined,
): MatchResult | null {
  if (homeScore == null || awayScore == null) return null;
  const home = Number(homeScore);
  const away = Number(awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  if (home > away) return "W";
  if (home < away) return "L";
  return "D";
}

/** Libellé court pour l’UI (ex. « 3 victoires d’affilée »). */
export function formatCurrentWinStreak(current: number): string | null {
  if (current < 2) return null;
  return `${current} victoires d’affilée`;
}

export function formatBestWinStreak(best: number): string | null {
  if (best < 2) return null;
  return `${best}V d’affilée`;
}
