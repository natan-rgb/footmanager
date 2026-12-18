/** Parse une date de match `YYYY-MM-DD` sans décalage de fuseau. */
export function parseMatchDate(value: string): Date {
  const day = value.includes("T") ? value.slice(0, 10) : value;
  return new Date(`${day}T12:00:00`);
}

export function formatMatchDate(
  value: string | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (!value) return "Date non définie";
  return parseMatchDate(value).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...options,
  });
}

export function formatMatchDateShort(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  return parseMatchDate(value).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
