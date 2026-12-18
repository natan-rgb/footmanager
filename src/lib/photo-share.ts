import { buildStoredPhotoShareUrl } from "@/lib/club-share-storage";
import { getHostedShareOrigin } from "@/lib/public-share-url";
import { buildWhatsAppSendHref } from "@/lib/share";

/**
 * Lien de partage photo.
 * - App hébergée en HTTPS public → vraie page /partage/photo/[token]
 * - Local / Wi‑Fi → image Storage (WhatsApp cliquable)
 */
export function buildPhotoShareUrl(shareToken: string): string {
  const origin = getHostedShareOrigin();
  if (origin) {
    return `${origin}/partage/photo/${shareToken}`;
  }
  return buildStoredPhotoShareUrl(shareToken, "jpg");
}

/** Href WhatsApp avec le lien HTTPS de la photo / page. */
export function buildPhotoWhatsAppHref(shareUrl: string): string {
  return buildWhatsAppSendHref(shareUrl);
}
