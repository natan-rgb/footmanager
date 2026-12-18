import type { SimulationEvent } from "@/lib/types";

export type MatchResultSummaryInput = {
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  events: SimulationEvent[];
  durationMinutes?: number;
};

export type GoalSummaryLine = {
  minute: number;
  goalOrder: number | null;
  team: "home" | "away" | "neutral";
  scorer: string | null;
  assist: string | null;
  homeAfter: number;
  awayAfter: number;
  /** Libellé court : « 1er but » ou « 23' » */
  whenLabel: string;
  text: string;
};

export function formatGoalOrderLabel(order: number): string {
  if (order <= 1) return "1er but";
  return `${order}e but`;
}

/** Construit la chronologie des buts avec le score qui évolue. */
export function buildGoalTimeline(
  events: SimulationEvent[],
): GoalSummaryLine[] {
  const goals = events
    .filter((e) => e.type === "goal" && (e.team === "home" || e.team === "away"))
    .slice()
    .sort((a, b) => {
      const orderA = a.goalOrder ?? Number.POSITIVE_INFINITY;
      const orderB = b.goalOrder ?? Number.POSITIVE_INFINITY;
      if (orderA !== orderB) return orderA - orderB;
      return a.minute - b.minute || a.team.localeCompare(b.team);
    });

  let home = 0;
  let away = 0;
  const lines: GoalSummaryLine[] = [];

  for (const event of goals) {
    if (event.team === "home") home += 1;
    else away += 1;

    const scorer = event.playerName?.trim() || null;
    const assist = event.assistPlayerName?.trim() || null;
    const who =
      event.team === "home"
        ? scorer
          ? assist
            ? `${scorer} (passe de ${assist})`
            : scorer
          : "But"
        : scorer
          ? scorer
          : "But adversaire";

    const goalOrder = event.goalOrder ?? null;
    const whenLabel =
      goalOrder !== null
        ? formatGoalOrderLabel(goalOrder)
        : event.minute > 0
          ? `${event.minute}'`
          : "But";

    lines.push({
      minute: event.minute,
      goalOrder,
      team: event.team,
      scorer,
      assist,
      homeAfter: home,
      awayAfter: away,
      whenLabel,
      text: `${whenLabel} ${who} — ${home}-${away}`,
    });
  }

  return lines;
}

/** Texte résumé prêt à afficher / partager. */
export function buildMatchResultSummaryText(
  input: MatchResultSummaryInput,
): string {
  const {
    homeName,
    awayName,
    homeScore,
    awayScore,
    events,
    durationMinutes,
  } = input;
  const timeline = buildGoalTimeline(events);
  const resultLabel =
    homeScore > awayScore
      ? "Victoire"
      : homeScore < awayScore
        ? "Défaite"
        : "Match nul";

  const lines = [
    "RÉSUMÉ DU MATCH",
    `${homeName} ${homeScore}-${awayScore} ${awayName}`,
    resultLabel,
    durationMinutes ? `Durée : ${durationMinutes} min` : null,
    "",
  ];

  if (timeline.length === 0) {
    lines.push("Aucun but chronométré.");
  } else {
    lines.push("Buts");
    for (const row of timeline) {
      lines.push(row.text);
    }
  }

  return lines.filter((line): line is string => line !== null).join("\n");
}

export type MatchReportParentInput = MatchResultSummaryInput & {
  matchDate?: string | null;
  venueLabel?: string | null;
};

/**
 * Compte rendu parents — ton simple, prêt WhatsApp (1 tap).
 */
export function buildMatchReportParentText(
  input: MatchReportParentInput,
): string {
  const {
    homeName,
    awayName,
    homeScore,
    awayScore,
    events,
    durationMinutes,
    matchDate,
    venueLabel,
  } = input;
  const timeline = buildGoalTimeline(events);
  const resultLabel =
    homeScore > awayScore
      ? "Victoire"
      : homeScore < awayScore
        ? "Défaite"
        : "Match nul";

  let dateLabel: string | null = null;
  if (matchDate) {
    dateLabel = new Date(`${matchDate}T12:00:00`).toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }

  const lines = [
    "Bonjour 👋",
    "",
    "Compte rendu du match",
    `${homeName} ${homeScore}-${awayScore} ${awayName}`,
    resultLabel,
    dateLabel ? `📅 ${dateLabel}` : null,
    venueLabel ? `📍 ${venueLabel}` : null,
    durationMinutes ? `⏱ ${durationMinutes} min` : null,
    "",
  ];

  if (timeline.length === 0) {
    lines.push("Aucun but chronométré.");
  } else {
    lines.push("Buts :");
    for (const row of timeline) {
      lines.push(`• ${row.text}`);
    }
  }

  lines.push("", "Merci pour votre soutien !", "— Le staff");

  return lines.filter((line): line is string => line !== null).join("\n");
}
