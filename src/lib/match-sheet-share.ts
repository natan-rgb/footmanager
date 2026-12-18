import { getConfiguredAppBase } from "@/lib/public-share-url";
import { supabase } from "@/lib/supabase/client";

/** Origine pour le lien QR (app hébergée, sinon l’origine courante). */
export function getMatchSheetShareOrigin(): string {
  const configured = getConfiguredAppBase();
  if (configured) return configured;
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "";
}

export function buildMatchSheetShareUrl(shareToken: string): string {
  const origin = getMatchSheetShareOrigin().replace(/\/$/, "");
  return `${origin}/partage/feuille/${shareToken}`;
}

/** Crée ou réutilise le jeton public de la feuille. */
export async function ensureMatchSheetShareToken(
  matchId: string,
  existingToken?: string | null,
): Promise<{ token: string } | { error: string }> {
  if (existingToken) return { token: existingToken };

  const token =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const { data, error } = await supabase
    .from("match_sheets")
    .update({
      share_token: token,
      updated_at: new Date().toISOString(),
    })
    .eq("id", matchId)
    .is("share_token", null)
    .select("share_token")
    .maybeSingle();

  if (error) return { error: error.message };

  if (data?.share_token) return { token: data.share_token as string };

  // Course : un autre onglet a déjà posé le token
  const { data: again, error: againErr } = await supabase
    .from("match_sheets")
    .select("share_token")
    .eq("id", matchId)
    .maybeSingle();

  if (againErr) return { error: againErr.message };
  if (again?.share_token) return { token: again.share_token as string };

  // Colonne encore vide (ex. update no-op) → force
  const { error: forceErr } = await supabase
    .from("match_sheets")
    .update({
      share_token: token,
      updated_at: new Date().toISOString(),
    })
    .eq("id", matchId);

  if (forceErr) return { error: forceErr.message };
  return { token };
}

export function buildQrImageUrl(data: string, size = 220): string {
  const params = new URLSearchParams({
    size: `${size}x${size}`,
    margin: "10",
    data,
  });
  return `https://api.qrserver.com/v1/create-qr-code/?${params.toString()}`;
}
