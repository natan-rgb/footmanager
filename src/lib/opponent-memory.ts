import { supabase } from "@/lib/supabase/client";

export const OPPONENT_STYLE_TAGS = [
  { id: "pressing_haut", label: "Pressing haut" },
  { id: "bloc_bas", label: "Bloc bas" },
  { id: "forts_airs", label: "Forts dans les airs" },
  { id: "faibles_cpa", label: "Faibles coups de pied arrêtés" },
  { id: "transitions", label: "Rapides en transition" },
  { id: "techniques", label: "Techniques" },
  { id: "physiques", label: "Physiques" },
  { id: "jeunes", label: "Effectif jeune" },
  { id: "experimentes", label: "Expérimentés" },
] as const;

export type OpponentStyleTagId = (typeof OPPONENT_STYLE_TAGS)[number]["id"];

export type OpponentMemory = {
  id: string;
  opponent_key: string;
  opponent_name: string;
  notes: string;
  strengths: string;
  weaknesses: string;
  style_tags: string[];
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
};

export type OpponentPastMatch = {
  id: string;
  match_date: string | null;
  home_score: number;
  away_score: number;
  result: "win" | "draw" | "loss";
};

/** Normalise le nom pour regrouper « O.M. », « OM », « om ». */
export function normalizeOpponentKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function styleTagLabel(id: string): string {
  return OPPONENT_STYLE_TAGS.find((t) => t.id === id)?.label ?? id;
}

export async function fetchOpponentMemory(
  opponentName: string,
): Promise<{ memory: OpponentMemory | null; error: string | null }> {
  const key = normalizeOpponentKey(opponentName);
  if (!key) return { memory: null, error: null };

  const { data, error } = await supabase
    .from("opponent_memories")
    .select("*")
    .eq("opponent_key", key)
    .maybeSingle();

  if (error) return { memory: null, error: error.message };
  return { memory: (data as OpponentMemory) ?? null, error: null };
}

export async function fetchOpponentMemoriesByKeys(
  keys: string[],
): Promise<{ byKey: Record<string, OpponentMemory>; error: string | null }> {
  const unique = [...new Set(keys.map((k) => normalizeOpponentKey(k)).filter(Boolean))];
  if (unique.length === 0) return { byKey: {}, error: null };

  const { data, error } = await supabase
    .from("opponent_memories")
    .select("*")
    .in("opponent_key", unique);

  if (error) return { byKey: {}, error: error.message };

  const byKey: Record<string, OpponentMemory> = {};
  for (const row of (data as OpponentMemory[]) ?? []) {
    byKey[row.opponent_key] = row;
  }
  return { byKey, error: null };
}

export async function upsertOpponentMemory(input: {
  opponentName: string;
  notes: string;
  strengths: string;
  weaknesses: string;
  style_tags: string[];
}): Promise<{ memory: OpponentMemory | null; error: string | null }> {
  const name = input.opponentName.trim();
  const key = normalizeOpponentKey(name);
  if (!key) return { memory: null, error: "Indique un nom d’adversaire." };

  const payload = {
    opponent_key: key,
    opponent_name: name,
    notes: input.notes.trim(),
    strengths: input.strengths.trim(),
    weaknesses: input.weaknesses.trim(),
    style_tags: input.style_tags,
    last_seen_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("opponent_memories")
    .upsert(payload, { onConflict: "opponent_key" })
    .select("*")
    .single();

  if (error) {
    // Fallback si upsert échoue (cache schéma / conflit) : update puis insert
    const { data: updated, error: upErr } = await supabase
      .from("opponent_memories")
      .update(payload)
      .eq("opponent_key", key)
      .select("*")
      .maybeSingle();
    if (!upErr && updated) {
      return { memory: updated as OpponentMemory, error: null };
    }
    const { data: inserted, error: insErr } = await supabase
      .from("opponent_memories")
      .insert(payload)
      .select("*")
      .single();
    if (insErr) return { memory: null, error: insErr.message || error.message };
    return { memory: inserted as OpponentMemory, error: null };
  }

  return { memory: data as OpponentMemory, error: null };
}

/** Historique des scores contre cet adversaire (clé normalisée). */
export async function fetchOpponentPastMatches(
  opponentName: string,
): Promise<{ matches: OpponentPastMatch[]; error: string | null }> {
  const key = normalizeOpponentKey(opponentName);
  if (!key) return { matches: [], error: null };

  const { data, error } = await supabase
    .from("match_sheets")
    .select("id, opponent, match_date, home_score, away_score")
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .order("match_date", { ascending: false, nullsFirst: false });

  if (error) return { matches: [], error: error.message };

  const matches: OpponentPastMatch[] = [];
  for (const row of data ?? []) {
    const opp = normalizeOpponentKey((row.opponent as string) ?? "");
    if (opp !== key) continue;
    const home = row.home_score as number;
    const away = row.away_score as number;
    matches.push({
      id: row.id as string,
      match_date: (row.match_date as string) ?? null,
      home_score: home,
      away_score: away,
      result: home > away ? "win" : home < away ? "loss" : "draw",
    });
  }

  return { matches, error: null };
}

/** Résumé court pour rappels accueil. */
export function opponentMemoryReminderLine(
  memory: OpponentMemory | null,
): string | null {
  if (!memory) return null;
  const bits: string[] = [];
  if (memory.style_tags?.length) {
    bits.push(
      memory.style_tags
        .slice(0, 2)
        .map(styleTagLabel)
        .join(", "),
    );
  }
  if (memory.weaknesses.trim()) {
    bits.push(`Faiblesse : ${memory.weaknesses.trim().slice(0, 60)}`);
  } else if (memory.notes.trim()) {
    bits.push(memory.notes.trim().slice(0, 70));
  }
  if (bits.length === 0) return null;
  return bits.join(" · ");
}
