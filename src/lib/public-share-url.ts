/**
 * Base HTTPS publique (Supabase Edge) — legacy / secours.
 */
export function getSupabaseFunctionsBase(): string {
  const raw = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  return raw ? `${raw}/functions/v1` : "";
}

/** True si l’URL est une IP locale / localhost (souvent grisée par WhatsApp). */
export function isLocalOrLanShareUrl(url: string): boolean {
  return /localhost|127\.0\.0\.1|192\.168\.|10\.\d+\.|172\.(1[6-9]|2\d|3[0-1])\./i.test(
    url,
  );
}

/**
 * URL de base de l’app pour les pages /partage/...
 * Une fois l’app hébergée : mets NEXT_PUBLIC_APP_URL=https://ton-domaine.com
 */
export function getConfiguredAppBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

/**
 * Vraies pages Next (/partage/...) utilisables dans WhatsApp
 * seulement si l’app est en HTTPS public (pas localhost / Wi‑Fi).
 *
 * En local / LAN : on garde les images Storage (liens cliquables).
 * Dès l’hébergement public : on remet les vraies pages automatiquement.
 */
export function canUseHostedSharePages(): boolean {
  const base = getConfiguredAppBase();
  if (!base) return false;
  if (!/^https:\/\//i.test(base)) return false;
  if (isLocalOrLanShareUrl(base)) return false;
  return true;
}

/** Origine à utiliser pour construire un lien /partage/... */
export function getHostedShareOrigin(): string | null {
  if (!canUseHostedSharePages()) return null;
  return getConfiguredAppBase();
}
