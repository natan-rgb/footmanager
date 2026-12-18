export type SetPiecePlan = {
  /** Ancien tireur unique (migré vers gauche si besoin) */
  taker_player_id: string | null;
  /** Tireur côté gauche */
  taker_left_player_id: string | null;
  /** Tireur côté droit */
  taker_right_player_id: string | null;
  near_post_player_id: string | null;
  far_post_player_id: string | null;
  runner_player_id: string | null;
  note: string;
};

export type MatchSetPieces = {
  corner: SetPiecePlan;
  free_kick: SetPiecePlan;
};

export type SetPieceKind = keyof MatchSetPieces;

export const SET_PIECE_KIND_LABELS: Record<SetPieceKind, string> = {
  corner: "Corner",
  free_kick: "Coup franc",
};

export const SET_PIECE_ROLE_FIELDS_BY_KIND: Record<
  SetPieceKind,
  readonly { key: keyof SetPiecePlan & string; label: string }[]
> = {
  corner: [
    { key: "taker_left_player_id", label: "Tireur gauche" },
    { key: "taker_right_player_id", label: "Tireur droite" },
    { key: "near_post_player_id", label: "1er poteau" },
    { key: "far_post_player_id", label: "2e poteau" },
    { key: "runner_player_id", label: "Course" },
  ],
  free_kick: [
    { key: "taker_left_player_id", label: "Tireur gauche" },
    { key: "taker_right_player_id", label: "Tireur droite" },
    { key: "near_post_player_id", label: "1er poteau" },
    { key: "far_post_player_id", label: "2e poteau" },
    { key: "runner_player_id", label: "Course" },
  ],
};

export type SetPieceRoleKey =
  (typeof SET_PIECE_ROLE_FIELDS_BY_KIND)[SetPieceKind][number]["key"];

const PLAYER_ID_KEYS = [
  "taker_player_id",
  "taker_left_player_id",
  "taker_right_player_id",
  "near_post_player_id",
  "far_post_player_id",
  "runner_player_id",
] as const;

export function emptySetPiecePlan(): SetPiecePlan {
  return {
    taker_player_id: null,
    taker_left_player_id: null,
    taker_right_player_id: null,
    near_post_player_id: null,
    far_post_player_id: null,
    runner_player_id: null,
    note: "",
  };
}

export function emptyMatchSetPieces(): MatchSetPieces {
  return {
    corner: emptySetPiecePlan(),
    free_kick: emptySetPiecePlan(),
  };
}

function asId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function parsePlan(raw: unknown): SetPiecePlan {
  if (!raw || typeof raw !== "object") return emptySetPiecePlan();
  const o = raw as Record<string, unknown>;
  const legacyTaker = asId(o.taker_player_id);
  const left = asId(o.taker_left_player_id);
  const right = asId(o.taker_right_player_id);
  return {
    taker_player_id: legacyTaker,
    // Ancien « tireur » unique → tireur gauche si pas encore de gauche
    taker_left_player_id: left ?? (!right ? legacyTaker : null),
    taker_right_player_id: right,
    near_post_player_id: asId(o.near_post_player_id),
    far_post_player_id: asId(o.far_post_player_id),
    runner_player_id: asId(o.runner_player_id),
    note: typeof o.note === "string" ? o.note : "",
  };
}

export function parseMatchSetPieces(raw: unknown): MatchSetPieces {
  if (!raw || typeof raw !== "object") return emptyMatchSetPieces();
  const o = raw as Record<string, unknown>;
  return {
    corner: parsePlan(o.corner),
    free_kick: parsePlan(o.free_kick),
  };
}

export function isSetPiecePlanEmpty(
  plan: SetPiecePlan | null | undefined,
): boolean {
  if (!plan) return true;
  return (
    PLAYER_ID_KEYS.every((key) => !plan[key]) && !(plan.note ?? "").trim()
  );
}

export function isMatchSetPiecesEmpty(pieces: MatchSetPieces): boolean {
  return (
    isSetPiecePlanEmpty(pieces.corner) && isSetPiecePlanEmpty(pieces.free_kick)
  );
}

/** Retire les joueurs qui ne sont plus dans la compo. */
export function pruneSetPiecesPlayers(
  pieces: MatchSetPieces,
  validPlayerIds: Set<string>,
): MatchSetPieces {
  const prune = (plan: SetPiecePlan): SetPiecePlan => {
    const next = { ...plan };
    for (const key of PLAYER_ID_KEYS) {
      const id = plan[key];
      next[key] = id && validPlayerIds.has(id) ? id : null;
    }
    return next;
  };
  return {
    corner: prune(pieces.corner),
    free_kick: prune(pieces.free_kick),
  };
}

export function formatSetPiecesShareLines(
  pieces: MatchSetPieces,
  resolveName: (playerId: string) => string,
): string[] {
  if (isMatchSetPiecesEmpty(pieces)) return [];

  const lines: string[] = ["", "Coups arrêtés"];
  for (const kind of ["corner", "free_kick"] as const) {
    const plan = pieces[kind];
    if (isSetPiecePlanEmpty(plan)) continue;
    lines.push(SET_PIECE_KIND_LABELS[kind]);
    for (const role of SET_PIECE_ROLE_FIELDS_BY_KIND[kind]) {
      const id = plan[role.key];
      if (typeof id === "string" && id) {
        lines.push(`  ${role.label} : ${resolveName(id)}`);
      }
    }
    if (plan.note.trim()) lines.push(`  Note : ${plan.note.trim()}`);
  }
  return lines;
}
