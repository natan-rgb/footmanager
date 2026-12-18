import type { Player } from "@/lib/types";

/** Nom affiché partout dans l’app (prénom + nom, sinon name legacy). */
export function playerDisplayName(
  player: Pick<Player, "name" | "first_name" | "last_name">,
): string {
  const full = [player.first_name, player.last_name]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" ");
  if (full) return full;
  return (player.name ?? "").trim() || "—";
}

/** Recompose le champ `name` pour compatibilité avec le reste de l’app. */
export function composePlayerName(firstName: string, lastName: string): string {
  return [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
}

/** Découpe un name legacy en prénom / nom. */
export function splitLegacyPlayerName(fullName: string): {
  first_name: string;
  last_name: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: "", last_name: "" };
  if (parts.length === 1) return { first_name: parts[0], last_name: "" };
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(" "),
  };
}

export {
  buildWorkPointsParentNote,
  buildWorkPointsShareText,
} from "@/lib/work-points-share";
