import { supabase } from "@/lib/supabase/client";
import type { Player } from "@/lib/types";

export type CallupStatus = "convoque" | "confirme" | "forfait";

export type MatchCallup = {
  id: string;
  match_sheet_id: string;
  player_id: string;
  status: CallupStatus;
  created_at: string;
  updated_at: string;
  player?: Player | null;
};

export const CALLUP_STATUS_LABELS: Record<CallupStatus, string> = {
  convoque: "Convoqué",
  confirme: "Confirmé",
  forfait: "Forfait",
};

export const CALLUP_STATUS_ORDER: CallupStatus[] = [
  "convoque",
  "confirme",
  "forfait",
];

export function nextCallupStatus(current: CallupStatus): CallupStatus {
  const idx = CALLUP_STATUS_ORDER.indexOf(current);
  return CALLUP_STATUS_ORDER[(idx + 1) % CALLUP_STATUS_ORDER.length];
}

export async function fetchMatchCallups(
  matchId: string,
): Promise<{ callups: MatchCallup[]; error: string | null }> {
  const { data, error } = await supabase
    .from("match_callups")
    .select("*, player:players(*)")
    .eq("match_sheet_id", matchId)
    .order("created_at", { ascending: true });

  if (error) return { callups: [], error: error.message };
  return { callups: (data as MatchCallup[]) ?? [], error: null };
}

export async function upsertCallup(options: {
  matchId: string;
  playerId: string;
  status?: CallupStatus;
}): Promise<{ callup: MatchCallup | null; error: string | null }> {
  const { data, error } = await supabase
    .from("match_callups")
    .upsert(
      {
        match_sheet_id: options.matchId,
        player_id: options.playerId,
        status: options.status ?? "convoque",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "match_sheet_id,player_id" },
    )
    .select("*, player:players(*)")
    .single();

  if (error) return { callup: null, error: error.message };
  return { callup: data as MatchCallup, error: null };
}

export async function updateCallupStatus(
  callupId: string,
  status: CallupStatus,
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("match_callups")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", callupId);
  return { error: error?.message ?? null };
}

export async function removeCallup(
  callupId: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("match_callups")
    .delete()
    .eq("id", callupId);
  return { error: error?.message ?? null };
}

export function buildCallupShareText(options: {
  teamName: string;
  opponent: string;
  matchDate: string | null;
  pitchName: string | null;
  venueLabel: string;
  durationMinutes: number;
  callupInfo?: string;
  callups: MatchCallup[];
}): string {
  const dateLabel = options.matchDate
    ? new Date(`${options.matchDate}T12:00:00`).toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "Date à confirmer";

  const place =
    options.pitchName?.trim() || options.venueLabel || "Lieu à confirmer";

  const info = options.callupInfo?.trim() ?? "";

  const confirmed = options.callups.filter((c) => c.status === "confirme");
  const pending = options.callups.filter((c) => c.status === "convoque");
  const forfeit = options.callups.filter((c) => c.status === "forfait");

  function lines(list: MatchCallup[]) {
    return list
      .map((c) => {
        const p = c.player;
        if (!p) return null;
        return `• N°${p.jersey_number} ${p.name}`;
      })
      .filter(Boolean) as string[];
  }

  return [
    "CONVOCATION",
    `${options.teamName} vs ${options.opponent || "Adversaire"}`,
    `📅 ${dateLabel}`,
    `📍 ${place}`,
    `⏱ ${options.durationMinutes} min`,
    ...(info ? ["", "Infos match", info] : []),
    "",
    confirmed.length > 0
      ? [`Confirmés (${confirmed.length})`, ...lines(confirmed), ""].join("\n")
      : null,
    pending.length > 0
      ? [`Convoqués (${pending.length})`, ...lines(pending), ""].join("\n")
      : null,
    forfeit.length > 0
      ? [`Forfaits (${forfeit.length})`, ...lines(forfeit), ""].join("\n")
      : null,
    "Merci de confirmer ta présence 👍",
    "",
    "Envoyé depuis FootManager",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
