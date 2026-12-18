"use client";

import { useMemo, useState } from "react";
import {
  SET_PIECE_KIND_LABELS,
  SET_PIECE_ROLE_FIELDS_BY_KIND,
  type MatchSetPieces,
  type SetPieceKind,
  type SetPiecePlan,
  type SetPieceRoleKey,
} from "@/lib/set-pieces";
import type { Player } from "@/lib/types";

type Props = {
  value: MatchSetPieces;
  squad: Player[];
  disabled?: boolean;
  onChange: (next: MatchSetPieces) => void;
  /** Sauve avec la valeur à jour (évite la course state/ref). */
  onSave?: (next: MatchSetPieces) => void;
};

type RolePicker = {
  kind: SetPieceKind;
  role: SetPieceRoleKey;
  label: string;
};

function playerLabel(player: Player | undefined) {
  if (!player) return "Choisir";
  return `${player.jersey_number}. ${player.name}`;
}

function RoleButton({
  label,
  player,
  disabled,
  onClick,
}: {
  label: string;
  player: Player | undefined;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="tap-scale flex min-h-12 w-full flex-col justify-center gap-0.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-left active:bg-white/5 disabled:opacity-40"
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
        {label}
      </span>
      <span
        className={`truncate text-sm font-medium ${
          player ? "text-white" : "text-[var(--mist)]"
        }`}
      >
        {playerLabel(player)}
      </span>
    </button>
  );
}

function PlanBlock({
  kind,
  plan,
  squadById,
  disabled,
  onPickRole,
  onChangeNote,
  onSaveNote,
}: {
  kind: SetPieceKind;
  plan: SetPiecePlan;
  squadById: Map<string, Player>;
  disabled?: boolean;
  onPickRole: (role: SetPieceRoleKey, label: string) => void;
  onChangeNote: (note: string) => void;
  onSaveNote: () => void;
}) {
  const roles = SET_PIECE_ROLE_FIELDS_BY_KIND[kind];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {roles.map((role) => {
          const playerId = plan[role.key];
          return (
            <RoleButton
              key={role.key}
              label={role.label}
              player={
                typeof playerId === "string" && playerId
                  ? squadById.get(playerId)
                  : undefined
              }
              disabled={disabled}
              onClick={() => onPickRole(role.key, role.label)}
            />
          );
        })}
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
          Schéma / consigne
        </span>
        <input
          value={plan.note}
          disabled={disabled}
          maxLength={160}
          placeholder={
            kind === "corner"
              ? "Ex. Court sur le 6, centre 1er poteau…"
              : "Ex. Mur à 4, frappe X…"
          }
          onChange={(e) => onChangeNote(e.target.value)}
          onBlur={onSaveNote}
          className="field min-h-12 text-base sm:text-sm"
          enterKeyHint="done"
          autoComplete="off"
        />
      </label>
    </div>
  );
}

export function SetPiecesPanel({
  value,
  squad,
  disabled,
  onChange,
  onSave,
}: Props) {
  const [kind, setKind] = useState<SetPieceKind>("corner");
  const [picker, setPicker] = useState<RolePicker | null>(null);

  const squadById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of squad) map.set(p.id, p);
    return map;
  }, [squad]);

  const plan = value[kind];

  function commit(next: MatchSetPieces) {
    onChange(next);
    onSave?.(next);
  }

  function updatePlan(nextPlan: SetPiecePlan, save: boolean) {
    const next = { ...value, [kind]: nextPlan };
    if (save) commit(next);
    else onChange(next);
  }

  function assignRole(playerId: string | null) {
    if (!picker) return;
    const nextPlan: SetPiecePlan = {
      ...value[picker.kind],
      [picker.role]: playerId,
    };
    const next = { ...value, [picker.kind]: nextPlan };
    setPicker(null);
    commit(next);
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
          Coups arrêtés
        </h2>
        <p className="text-xs text-[var(--mist)] sm:text-sm">
          Tireur, poteaux et course — liés à la compo
        </p>
      </div>

      <div
        className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--line)] bg-[var(--ink)]/50 p-1"
        role="tablist"
        aria-label="Type de coup arrêté"
      >
        {(["corner", "free_kick"] as const).map((k) => {
          const active = kind === k;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setKind(k)}
              className={`tap-scale min-h-11 rounded-xl px-2 text-sm font-semibold transition ${
                active
                  ? "bg-[var(--turf)] text-white"
                  : "text-[var(--mist)] active:bg-white/5"
              }`}
            >
              {SET_PIECE_KIND_LABELS[k]}
            </button>
          );
        })}
      </div>

      {squad.length === 0 ? (
        <p className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm text-[var(--mist)]">
          Place d&apos;abord des joueurs dans la compo pour remplir les rôles.
        </p>
      ) : (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--ink)]/40 p-3 sm:p-4">
          <PlanBlock
            kind={kind}
            plan={plan}
            squadById={squadById}
            disabled={disabled}
            onPickRole={(role, label) =>
              setPicker({ kind, role, label })
            }
            onChangeNote={(note) => updatePlan({ ...plan, note }, false)}
            onSaveNote={() => onSave?.(value)}
          />
        </div>
      )}

      {picker && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-4"
          onClick={() => setPicker(null)}
          role="presentation"
        >
          <div
            className="max-h-[85vh] w-full max-w-md overflow-hidden rounded-t-3xl border border-[var(--line)] bg-[var(--panel-solid)] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${SET_PIECE_KIND_LABELS[picker.kind]} · ${picker.label}`}
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
              <span className="h-1 w-10 rounded-full bg-white/25" />
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate font-semibold text-white">
                  {picker.label}
                </h3>
                <p className="truncate text-xs text-[var(--mist)]">
                  {SET_PIECE_KIND_LABELS[picker.kind]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPicker(null)}
                className="tap-scale min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-[var(--mist)] active:bg-white/10"
              >
                Fermer
              </button>
            </div>
            <div className="max-h-[min(65vh,28rem)] overflow-y-auto overscroll-contain p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => assignRole(null)}
                className="tap-scale mb-1 flex min-h-12 w-full items-center rounded-xl px-3 py-3 text-left text-sm font-medium text-red-200 active:bg-red-500/10"
              >
                Retirer ce rôle
              </button>
              {squad.map((player) => {
                const selected =
                  value[picker.kind][picker.role] === player.id;
                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => assignRole(player.id)}
                    className={`tap-scale flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-white/5 disabled:opacity-50 ${
                      selected ? "bg-[var(--turf)]/20" : ""
                    }`}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-base text-[var(--turf-bright)]">
                      {player.jersey_number}
                    </span>
                    <span className="min-w-0 truncate font-medium text-white">
                      {player.name}
                    </span>
                    {selected ? (
                      <span className="ml-auto shrink-0 text-xs font-semibold text-[var(--turf-bright)]">
                        ✓
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
