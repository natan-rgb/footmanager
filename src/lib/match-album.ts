import { supabase } from "@/lib/supabase/client";

export type AlbumSlot = "gallery" | "before" | "after";

export type MatchAlbumPhoto = {
  id: string;
  title: string;
  image_data: string;
  album_slot: AlbumSlot;
  match_sheet_id: string | null;
  sort_order: number;
  created_at: string;
};

const SLOT_LABELS: Record<AlbumSlot, string> = {
  gallery: "Album",
  before: "Avant-match",
  after: "Après-match",
};

export function albumSlotLabel(slot: AlbumSlot): string {
  return SLOT_LABELS[slot] ?? "Album";
}

export async function fetchMatchAlbumPhotos(
  matchId: string,
): Promise<{ photos: MatchAlbumPhoto[]; error: string | null }> {
  const { data, error } = await supabase
    .from("team_photos")
    .select(
      "id, title, image_data, album_slot, match_sheet_id, sort_order, created_at",
    )
    .eq("match_sheet_id", matchId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) return { photos: [], error: error.message };
  return { photos: (data as MatchAlbumPhoto[]) ?? [], error: null };
}

/**
 * Si le match a déjà une photo d’après-match et qu’elle n’est pas dans l’album,
 * on l’ajoute automatiquement.
 */
export async function syncAfterMatchPhotoToAlbum(options: {
  matchId: string;
  afterMatchPhoto: string | null;
  matchLabel: string;
}): Promise<string | null> {
  const image = options.afterMatchPhoto?.trim();
  if (!image) return null;

  const { data: existing } = await supabase
    .from("team_photos")
    .select("id")
    .eq("match_sheet_id", options.matchId)
    .eq("album_slot", "after")
    .limit(1)
    .maybeSingle();

  if (existing?.id) return null;

  const { error } = await supabase.from("team_photos").insert({
    title: `Après · ${options.matchLabel}`.slice(0, 80),
    caption: "",
    image_data: image,
    match_sheet_id: options.matchId,
    album_slot: "after",
    sort_order: 0,
    updated_at: new Date().toISOString(),
  });

  return error?.message ?? null;
}

export async function addPhotoToMatchAlbum(options: {
  matchId: string;
  imageData: string;
  title: string;
  slot: AlbumSlot;
}): Promise<{ error: string | null }> {
  const { data: rows } = await supabase
    .from("team_photos")
    .select("sort_order")
    .eq("match_sheet_id", options.matchId);

  const nextOrder =
    rows && rows.length > 0
      ? Math.max(...rows.map((r) => (r.sort_order as number) ?? 0)) + 1
      : 0;

  const { error } = await supabase.from("team_photos").insert({
    title: options.title.trim() || albumSlotLabel(options.slot),
    caption: "",
    image_data: options.imageData,
    match_sheet_id: options.matchId,
    album_slot: options.slot,
    sort_order: nextOrder,
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: error.message };

  // Miroir sur le champ historique du match pour l’après-match
  if (options.slot === "after") {
    await supabase
      .from("match_sheets")
      .update({
        after_match_photo: options.imageData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", options.matchId)
      .is("after_match_photo", null);
  }

  return { error: null };
}
