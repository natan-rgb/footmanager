export type MatchChecklistItem = {
  id: string;
  label: string;
  done: boolean;
};

/** Checklist jour J proposée par défaut sur chaque match. */
export const DEFAULT_MATCH_CHECKLIST: MatchChecklistItem[] = [
  { id: "maillots", label: "Maillots", done: false },
  { id: "ballons", label: "Ballons", done: false },
  { id: "collation", label: "Collation", done: false },
  { id: "gourdes", label: "Gourdes / eau", done: false },
  { id: "trousse", label: "Trousse de soins", done: false },
  { id: "chasubles", label: "Chasubles", done: false },
  { id: "feuille", label: "Feuille de match", done: false },
];

export function parseMatchChecklist(raw: unknown): MatchChecklistItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_MATCH_CHECKLIST.map((item) => ({ ...item }));
  }

  const out: MatchChecklistItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!id || !label) continue;
    out.push({ id, label, done: Boolean(row.done) });
  }

  return out.length > 0
    ? out
    : DEFAULT_MATCH_CHECKLIST.map((item) => ({ ...item }));
}

export function checklistProgress(items: MatchChecklistItem[]) {
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  return { done, total };
}
