import { publishTextSharePage } from "@/lib/club-share-storage";

type SharePayload = {
  title?: string;
  text: string;
  /** Numéro optionnel pour ouvrir un chat WhatsApp direct */
  phone?: string;
};

export type ShareResult =
  | "whatsapp"
  | "native"
  | "clipboard"
  | "sms"
  | "unavailable"
  | "cancelled";

/** Normalise un n° FR/intl pour wa.me (chiffres seuls, sans +). */
export function normalizePhoneForWhatsApp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let digits = trimmed.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  digits = digits.replace(/\D/g, "");

  if (digits.length < 8) return null;

  // France : 06… / 07… → 336… / 337…
  if (digits.length === 10 && digits.startsWith("0")) {
    digits = `33${digits.slice(1)}`;
  }

  return digits;
}

export function formatPhoneLabel(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "";
  return cleaned;
}

function openWhatsAppUrl(url: string): boolean {
  if (typeof window === "undefined") return false;

  // Gesture utilisateur : <a> marche mieux que window.open sur iPhone
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return true;
}

function isAndroidUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android/i.test(navigator.userAgent || "");
}

/**
 * Href WhatsApp prêt pour un vrai <a href>.
 * Android : schéma whatsapp:// (ouvre l’app, pas Chrome).
 * Autres : wa.me
 */
export function buildWhatsAppSendHref(text: string, phone?: string): string {
  const raw = text.trim();
  const body = encodeURIComponent(raw);
  const normalized = phone ? normalizePhoneForWhatsApp(phone) : null;

  if (isAndroidUserAgent()) {
    // Ouvre directement l’appli WhatsApp sur Android
    if (normalized) {
      return `whatsapp://send?phone=${normalized}&text=${body}`;
    }
    return `whatsapp://send?text=${body}`;
  }

  if (normalized) return `https://wa.me/${normalized}?text=${body}`;
  return `https://wa.me/?text=${body}`;
}

/** Ouvre WhatsApp (chat direct si numéro, sinon choix du contact). */
export function openWhatsApp(text: string, phone?: string): boolean {
  const body = text.trim();
  if (!body) return false;

  if (typeof window === "undefined") return false;

  const href = buildWhatsAppSendHref(body, phone);

  // Android : navigation directe (évite l’onglet Chrome vide)
  if (isAndroidUserAgent()) {
    window.location.href = href;
    // Secours si l’app n’est pas installée
    window.setTimeout(() => {
      const normalized = phone ? normalizePhoneForWhatsApp(phone) : null;
      const fallback = normalized
        ? `https://wa.me/${normalized}?text=${encodeURIComponent(body)}`
        : `https://wa.me/?text=${encodeURIComponent(body)}`;
      window.location.href = fallback;
    }, 1200);
    return true;
  }

  return openWhatsAppUrl(href);
}

/** Ouvre SMS prérempli (iPhone / Android). */
export function openSms(text: string, phone?: string): boolean {
  const body = text.trim();
  if (!body || typeof window === "undefined") return false;

  const normalized = phone ? normalizePhoneForWhatsApp(phone) : null;
  // sms: sur iOS utilise &body= ; Android préfère ?body=
  const recipient = normalized ? `+${normalized}` : "";
  const url = recipient
    ? `sms:${recipient}?&body=${encodeURIComponent(body)}`
    : `sms:?&body=${encodeURIComponent(body)}`;

  window.location.href = url;
  return true;
}

export async function copyShareText(text: string): Promise<boolean> {
  const body = text.trim();
  if (!body) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(body);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/** Menu de partage natif du téléphone (WhatsApp, Messages, Mail…). */
export async function shareNative(payload: SharePayload): Promise<ShareResult> {
  const text = payload.text.trim();
  if (!text) return "unavailable";

  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({
        title: payload.title,
        text,
      });
      return "native";
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") return "cancelled";
  }

  return "unavailable";
}

/**
 * Partage WhatsApp via lien HTTPS :
 * - App hébergée (NEXT_PUBLIC_APP_URL=https://…) → vraie page /partage/note/…
 * - Local / Wi‑Fi → image Storage (cliquable dans WhatsApp)
 */
export async function sharePreferWhatsApp(
  payload: SharePayload,
): Promise<ShareResult> {
  const text = payload.text.trim();
  if (!text) return "unavailable";

  const title = (payload.title || "Partage FootManager").trim();
  const published = await publishTextSharePage({ title, text });

  if ("error" in published) {
    // Secours : ancien comportement (texte brut) si Storage échoue
    if (openWhatsApp(text, payload.phone)) return "whatsapp";
    if (await copyShareText(text)) return "clipboard";
    return "unavailable";
  }

  if (openWhatsApp(published.url, payload.phone)) return "whatsapp";
  if (await copyShareText(published.url)) return "clipboard";
  return "unavailable";
}

export function shareResultMessage(result: ShareResult): string | null {
  switch (result) {
    case "whatsapp":
      return "WhatsApp ouvert avec le lien de la page.";
    case "native":
      return "Partage envoyé.";
    case "clipboard":
      return "Lien copié — colle-le dans WhatsApp.";
    case "sms":
      return "Ouverture des Messages…";
    case "cancelled":
      return null;
    default:
      return null;
  }
}
