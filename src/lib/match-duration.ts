import type { MatchFormat } from "@/lib/types";

/** Durée par défaut actuelle (foot à 11 = 80 min). */
export const DEFAULT_MATCH_DURATION_MINUTES: Record<MatchFormat, number> = {
  "11": 80,
  "5": 40,
};

/** Choix rapides proposés au coach. */
export const MATCH_DURATION_OPTIONS = [
  40, 50, 60, 70, 80, 90, 100,
] as const;

export function defaultDurationForFormat(format: MatchFormat): number {
  return DEFAULT_MATCH_DURATION_MINUTES[format] ?? 80;
}

export function clampMatchDuration(value: unknown, format?: MatchFormat): number {
  const fallback = format
    ? defaultDurationForFormat(format)
    : DEFAULT_MATCH_DURATION_MINUTES["11"];
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(20, Math.min(120, Math.round(n)));
}
