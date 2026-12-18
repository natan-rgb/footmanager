import { checklistProgress, parseMatchChecklist } from "@/lib/match-checklist";
import {
  fetchOpponentMemoriesByKeys,
  normalizeOpponentKey,
  opponentMemoryReminderLine,
} from "@/lib/opponent-memory";
import { supabase } from "@/lib/supabase/client";
import type { MatchSheet } from "@/lib/types";

export type MatchReminder = {
  matchId: string;
  opponent: string;
  matchDate: string | null;
  /** 0 = aujourd’hui, 1 = demain, etc. */
  daysUntil: number;
  whenLabel: string;
  issues: string[];
  startersCount: number;
  callupsTotal: number;
  callupsPending: number;
  checklistDone: number;
  checklistTotal: number;
  /** Extrait mémoire adversaire (tags / faiblesse) */
  opponentMemoryLine: string | null;
};

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function daysBetween(a: Date, b: Date) {
  const ms = startOfDay(b).getTime() - startOfDay(a).getTime();
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

function whenLabel(daysUntil: number) {
  if (daysUntil < 0) return `Il y a ${Math.abs(daysUntil)} jour${Math.abs(daysUntil) > 1 ? "s" : ""}`;
  if (daysUntil === 0) return "Aujourd’hui";
  if (daysUntil === 1) return "Demain";
  return `Dans ${daysUntil} jours`;
}

/** Rappels pour matchs à venir (J-2 → J+0), avec points à corriger. */
export async function fetchMatchReminders(): Promise<{
  reminders: MatchReminder[];
  error: string | null;
}> {
  const today = startOfDay(new Date());
  const from = new Date(today);
  from.setDate(from.getDate() - 1);
  const to = new Date(today);
  to.setDate(to.getDate() + 2);

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const { data: matches, error } = await supabase
    .from("match_sheets")
    .select(
      "id, opponent, match_date, match_checklist, simulated_at, home_score, away_score",
    )
    .is("simulated_at", null)
    .gte("match_date", fromStr)
    .lte("match_date", toStr)
    .order("match_date", { ascending: true });

  if (error) return { reminders: [], error: error.message };

  const sheets = (matches as MatchSheet[]) ?? [];
  const candidates = sheets.filter((match) => {
    if (match.home_score !== null && match.away_score !== null) return false;
    if (!match.match_date) return false;
    const matchDay = startOfDay(new Date(`${match.match_date}T12:00:00`));
    const daysUntil = daysBetween(today, matchDay);
    return daysUntil >= 0 && daysUntil <= 2;
  });

  const opponentKeys = candidates.map((m) =>
    normalizeOpponentKey((m.opponent ?? "").trim()),
  );
  const { byKey: memories } = await fetchOpponentMemoriesByKeys(opponentKeys);

  const reminders: MatchReminder[] = [];

  for (const match of candidates) {
    const dateStr = match.match_date as string;
    const matchDay = startOfDay(new Date(`${dateStr}T12:00:00`));
    const daysUntil = daysBetween(today, matchDay);

    const [{ count: startersCount }, { data: callups }] = await Promise.all([
      supabase
        .from("match_sheet_players")
        .select("id", { count: "exact", head: true })
        .eq("match_sheet_id", match.id)
        .eq("role", "starter"),
      supabase
        .from("match_callups")
        .select("id, status")
        .eq("match_sheet_id", match.id),
    ]);

    const callupRows = callups ?? [];
    const callupsPending = callupRows.filter(
      (c) => c.status === "convoque",
    ).length;
    const checklist = parseMatchChecklist(match.match_checklist);
    const { done, total } = checklistProgress(checklist);

    const issues: string[] = [];
    const starters = startersCount ?? 0;
    if (starters < 1) issues.push("Feuille incomplète (aucun titulaire)");
    else if (starters < 7) issues.push(`Peu de titulaires (${starters})`);

    if (callupRows.length === 0) {
      issues.push("Aucune convocation");
    } else if (callupsPending > 0) {
      issues.push(
        `${callupsPending} convocation${callupsPending > 1 ? "s" : ""} sans confirmation`,
      );
    }

    if (total > 0 && done < total) {
      issues.push(`Checklist ${done}/${total}`);
    }

    const opponent = (match.opponent ?? "").trim() || "Adversaire";
    const mem = memories[normalizeOpponentKey(opponent)] ?? null;
    const opponentMemoryLine = opponentMemoryReminderLine(mem);

    reminders.push({
      matchId: match.id,
      opponent,
      matchDate: dateStr,
      daysUntil,
      whenLabel: whenLabel(daysUntil),
      issues:
        issues.length > 0
          ? issues
          : ["Prêt — rien d’urgent à corriger"],
      startersCount: starters,
      callupsTotal: callupRows.length,
      callupsPending,
      checklistDone: done,
      checklistTotal: total,
      opponentMemoryLine,
    });
  }

  return { reminders, error: null };
}
