import { supabase } from "@/lib/supabase/client";
import type {
  MatchFormat,
  TypicalLineupEntry,
} from "@/lib/types";

export type { TypicalLineupEntry };

export type TypicalLineup = {
  match_format: MatchFormat;
  formation: string;
  entries: TypicalLineupEntry[];
  updated_at: string;
};

function parseEntries(raw: unknown): TypicalLineupEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TypicalLineupEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const playerId = typeof row.player_id === "string" ? row.player_id : "";
    const role = row.role === "substitute" ? "substitute" : "starter";
    const slot =
      typeof row.slot_index === "number"
        ? row.slot_index
        : Number(row.slot_index);
    if (!playerId || !Number.isFinite(slot) || slot < 0) continue;
    out.push({ player_id: playerId, role, slot_index: Math.floor(slot) });
  }
  return out;
}

export async function fetchTypicalLineup(
  matchFormat: MatchFormat,
): Promise<TypicalLineup | null> {
  const { data, error } = await supabase
    .from("typical_lineups")
    .select("match_format, formation, entries, updated_at")
    .eq("match_format", matchFormat)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as {
    match_format: MatchFormat;
    formation: string;
    entries: unknown;
    updated_at: string;
  };
  return {
    match_format: row.match_format,
    formation: row.formation,
    entries: parseEntries(row.entries),
    updated_at: row.updated_at,
  };
}

export async function saveTypicalLineup(input: {
  matchFormat: MatchFormat;
  formation: string;
  entries: TypicalLineupEntry[];
}): Promise<{ error: string | null }> {
  const { error } = await supabase.from("typical_lineups").upsert(
    {
      match_format: input.matchFormat,
      formation: input.formation,
      entries: input.entries,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "match_format" },
  );
  return { error: error?.message ?? null };
}

/** Retire des joueurs de tous les onze types sauvegardés (11 et 5). */
export async function removePlayersFromTypicalLineups(
  playerIds: string[],
): Promise<{ removedCount: number; formatsTouched: MatchFormat[] }> {
  const ids = [...new Set(playerIds.filter(Boolean))];
  if (ids.length === 0) {
    return { removedCount: 0, formatsTouched: [] };
  }

  const idSet = new Set(ids);
  const { data, error } = await supabase
    .from("typical_lineups")
    .select("match_format, formation, entries");

  if (error || !data) {
    return { removedCount: 0, formatsTouched: [] };
  }

  let removedCount = 0;
  const formatsTouched: MatchFormat[] = [];

  for (const row of data as {
    match_format: MatchFormat;
    formation: string;
    entries: unknown;
  }[]) {
    const entries = parseEntries(row.entries);
    const kept = entries.filter((e) => !idSet.has(e.player_id));
    const removed = entries.length - kept.length;
    if (removed === 0) continue;

    const { error: saveErr } = await saveTypicalLineup({
      matchFormat: row.match_format,
      formation: row.formation,
      entries: kept,
    });
    if (saveErr) continue;

    removedCount += removed;
    formatsTouched.push(row.match_format);
  }

  return { removedCount, formatsTouched };
}
