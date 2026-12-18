import { supabase } from "@/lib/supabase/client";
import type { SimulationEvent } from "@/lib/types";

export type CareerDelta = Record<string, { goals: number; assists: number }>;

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

/**
 * Compte buts + passes décisives domicile.
 * Résout le joueur par id, sinon par nom.
 */
export function countCareerFromEvents(
  events: SimulationEvent[],
  roster: { id: string; name: string }[],
): CareerDelta {
  const byId = new Set(roster.map((p) => p.id));
  const byName = new Map(
    roster.map((p) => [normalizeName(p.name), p.id] as const),
  );
  const delta: CareerDelta = {};

  function resolveId(id?: string, name?: string): string | null {
    if (id && byId.has(id)) return id;
    if (name) {
      const found = byName.get(normalizeName(name));
      if (found) return found;
    }
    return null;
  }

  function bump(id: string | null, field: "goals" | "assists") {
    if (!id) return;
    if (!delta[id]) delta[id] = { goals: 0, assists: 0 };
    delta[id][field] += 1;
  }

  for (const event of events) {
    if (event.type !== "goal" || event.team !== "home") continue;
    bump(resolveId(event.playerId, event.playerName), "goals");
    bump(resolveId(event.assistPlayerId, event.assistPlayerName), "assists");
  }

  return delta;
}

async function applyCareerDelta(delta: CareerDelta): Promise<string | null> {
  const entries = Object.entries(delta);
  if (entries.length === 0) return null;

  for (const [playerId, change] of entries) {
    const goalsAdd = change.goals;
    const assistsAdd = change.assists;
    if (goalsAdd === 0 && assistsAdd === 0) continue;

    if (goalsAdd >= 0 && assistsAdd >= 0) {
      const { error: rpcErr } = await supabase.rpc(
        "increment_player_career_stats",
        {
          p_player_id: playerId,
          p_goals: goalsAdd,
          p_assists: assistsAdd,
        },
      );

      if (!rpcErr) continue;
      // Fallback si la RPC n'est pas dispo (ou delta négatif plus bas)
    }

    const { data: current, error: readErr } = await supabase
      .from("players")
      .select("goals, assists")
      .eq("id", playerId)
      .single();
    if (readErr) return readErr.message;

    const { error: upErr } = await supabase
      .from("players")
      .update({
        goals: Math.max(0, (current?.goals ?? 0) + goalsAdd),
        assists: Math.max(0, (current?.assists ?? 0) + assistsAdd),
        updated_at: new Date().toISOString(),
      })
      .eq("id", playerId);
    if (upErr) return upErr.message;
  }

  return null;
}

/**
 * Ajoute buts + passes au cumul carrière à partir d’un résumé de match.
 */
export async function addCareerStats(
  events: SimulationEvent[],
): Promise<string | null> {
  const { data: roster, error: rosterErr } = await supabase
    .from("players")
    .select("id, name");

  if (rosterErr) return rosterErr.message;

  return applyCareerDelta(countCareerFromEvents(events, roster ?? []));
}

/**
 * Corrige le cumul quand on modifie un résultat déjà enregistré
 * (ajoute ou retire la différence buts / passes).
 */
export async function syncCareerStatsOnResultEdit(
  previousEvents: SimulationEvent[],
  nextEvents: SimulationEvent[],
): Promise<string | null> {
  const { data: roster, error: rosterErr } = await supabase
    .from("players")
    .select("id, name");

  if (rosterErr) return rosterErr.message;

  const before = countCareerFromEvents(previousEvents, roster ?? []);
  const after = countCareerFromEvents(nextEvents, roster ?? []);
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  const delta: CareerDelta = {};

  for (const id of ids) {
    const goals = (after[id]?.goals ?? 0) - (before[id]?.goals ?? 0);
    const assists = (after[id]?.assists ?? 0) - (before[id]?.assists ?? 0);
    if (goals !== 0 || assists !== 0) {
      delta[id] = { goals, assists };
    }
  }

  return applyCareerDelta(delta);
}
