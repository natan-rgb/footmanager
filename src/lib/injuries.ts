import { supabase } from "@/lib/supabase/client";
import type { Player, PlayerRole } from "@/lib/types";

export type InjuryReturnInfo = {
  slot: number;
  role: PlayerRole;
  matchId: string;
};

/** Mémorise le poste pour y remettre le joueur après blessure. */
export async function rememberInjuryReturn(
  playerId: string,
  info: InjuryReturnInfo,
) {
  await supabase
    .from("players")
    .update({
      injury_return_slot: info.slot,
      injury_return_role: info.role,
      injury_return_match_id: info.matchId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", playerId);
}

/** Remet le joueur à son poste s'il est libre, puis efface le souvenir. */
export async function restorePlayerToSlot(player: Player): Promise<boolean> {
  const matchId = player.injury_return_match_id;
  const slot = player.injury_return_slot;
  const role = player.injury_return_role as PlayerRole | null;

  if (!matchId || slot === null || slot === undefined || !role) {
    await clearInjuryReturn(player.id);
    return false;
  }

  const { data: occupied } = await supabase
    .from("match_sheet_players")
    .select("id")
    .eq("match_sheet_id", matchId)
    .eq("role", role)
    .eq("slot_index", slot)
    .maybeSingle();

  const { data: alreadyOnSheet } = await supabase
    .from("match_sheet_players")
    .select("id")
    .eq("match_sheet_id", matchId)
    .eq("player_id", player.id)
    .maybeSingle();

  if (!occupied && !alreadyOnSheet) {
    await supabase.from("match_sheet_players").insert({
      match_sheet_id: matchId,
      player_id: player.id,
      role,
      slot_index: slot,
    });
  }

  await clearInjuryReturn(player.id);
  return !occupied && !alreadyOnSheet;
}

export async function clearInjuryReturn(playerId: string) {
  await supabase
    .from("players")
    .update({
      injury_return_slot: null,
      injury_return_role: null,
      injury_return_match_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", playerId);
}
