"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  SET_PIECE_KIND_LABELS,
  SET_PIECE_ROLE_FIELDS_BY_KIND,
  emptyMatchSetPieces,
  isSetPiecePlanEmpty,
  type MatchSetPieces,
  type SetPieceKind,
} from "@/lib/set-pieces";

export type VestiairePlayerLine = {
  number: number;
  name: string;
  isCaptain?: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  teamName: string;
  opponent: string;
  captainName: string | null;
  instructions: string;
  setPieces: MatchSetPieces;
  resolvePlayerName: (id: string) => string;
  starters?: VestiairePlayerLine[];
  substitutes?: VestiairePlayerLine[];
  kitColor?: string;
  numberColor?: string;
  formationName?: string;
};

type TakerLine = {
  context: string;
  side: string;
  name: string;
};

function collectTakers(
  setPieces: MatchSetPieces,
  resolvePlayerName: (id: string) => string,
): TakerLine[] {
  const lines: TakerLine[] = [];
  for (const kind of ["corner", "free_kick"] as const) {
    const plan = setPieces[kind];
    if (!plan) continue;
    const context = SET_PIECE_KIND_LABELS[kind];
    if (plan.taker_left_player_id) {
      lines.push({
        context,
        side: "Gauche",
        name: resolvePlayerName(plan.taker_left_player_id),
      });
    }
    if (plan.taker_right_player_id) {
      lines.push({
        context,
        side: "Droite",
        name: resolvePlayerName(plan.taker_right_player_id),
      });
    }
    if (
      plan.taker_player_id &&
      !plan.taker_left_player_id &&
      !plan.taker_right_player_id
    ) {
      lines.push({
        context,
        side: "Tireur",
        name: resolvePlayerName(plan.taker_player_id),
      });
    }
  }
  return lines;
}

function PlayerRows({
  players,
  kitColor,
  numberColor,
}: {
  players: VestiairePlayerLine[];
  kitColor: string;
  numberColor: string;
}) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {players.map((p) => (
        <li
          key={`${p.number}-${p.name}`}
          className="flex min-h-12 items-center gap-2.5 rounded-2xl border border-white/10 bg-black/35 px-2.5 py-2"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-black tabular-nums"
            style={{ backgroundColor: kitColor, color: numberColor }}
          >
            {p.number}
          </span>
          <span className="min-w-0 truncate text-lg font-semibold">
            {p.name}
          </span>
          {p.isCaptain ? (
            <span
              className="ml-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black"
              style={{
                backgroundColor: "var(--turf-bright)",
                color: "var(--ink)",
              }}
            >
              C
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function schemeLines(
  kind: SetPieceKind,
  setPieces: MatchSetPieces,
  resolvePlayerName: (id: string) => string,
): string[] {
  const plan = setPieces[kind];
  if (isSetPiecePlanEmpty(plan)) return [];
  const lines: string[] = [];
  for (const role of SET_PIECE_ROLE_FIELDS_BY_KIND[kind]) {
    const id = plan?.[role.key];
    if (typeof id === "string" && id) {
      lines.push(`${role.label} : ${resolvePlayerName(id)}`);
    }
  }
  const note = (plan?.note ?? "").trim();
  if (note) lines.push(`Note : ${note}`);
  return lines;
}

export function VestiaireMode({
  open,
  onClose,
  teamName,
  opponent,
  captainName,
  instructions: instructionsProp,
  setPieces: setPiecesProp,
  resolvePlayerName,
  starters: startersProp,
  substitutes: substitutesProp,
  kitColor = "#1a6b3c",
  numberColor = "#ffffff",
  formationName,
}: Props) {
  const instructions = instructionsProp ?? "";
  const setPieces = setPiecesProp ?? emptyMatchSetPieces();
  const starters = Array.isArray(startersProp) ? startersProp : [];
  const substitutes = Array.isArray(substitutesProp) ? substitutesProp : [];
  const wakeRef = useRef<WakeLockSentinel | null>(null);

  const takers = useMemo(
    () => collectTakers(setPieces, resolvePlayerName),
    [setPieces, resolvePlayerName],
  );

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const requestWake = async () => {
      try {
        if ("wakeLock" in navigator) {
          wakeRef.current = await navigator.wakeLock.request("screen");
        }
      } catch {
        // ignore
      }
    };
    void requestWake();

    const onVisibility = () => {
      if (document.visibilityState === "visible") void requestWake();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      void wakeRef.current?.release();
      wakeRef.current = null;
    };
  }, [open, onClose]);

  if (!open) return null;

  const cornerLines = schemeLines("corner", setPieces, resolvePlayerName);
  const fkLines = schemeLines("free_kick", setPieces, resolvePlayerName);
  const hasAnything =
    Boolean(captainName) ||
    Boolean(instructions.trim()) ||
    takers.length > 0 ||
    cornerLines.length > 0 ||
    fkLines.length > 0 ||
    starters.length > 0 ||
    substitutes.length > 0;

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-[#030c08] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Mode vestiaire"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
        style={{ backgroundColor: kitColor }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 90% 50% at 50% -8%, ${kitColor}44, transparent 55%)`,
        }}
        aria-hidden
      />

      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 px-3 pb-2 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-6">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--turf-bright)]">
            Vestiaire
            {formationName ? ` · ${formationName}` : ""}
          </p>
          <p className="truncate text-sm font-semibold text-white/85">
            {teamName}
            <span className="text-white/40"> vs </span>
            {opponent}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="tap-scale min-h-11 shrink-0 rounded-full border border-white/25 bg-black/40 px-4 text-sm font-semibold"
        >
          Fermer
        </button>
      </header>

      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-3">
          {!hasAnything ? (
            <p className="rounded-2xl border border-white/10 bg-black/30 px-4 py-5 text-center text-base text-white/60">
              Remplis d’abord la compo, les tireurs, le capitaine ou les
              consignes.
            </p>
          ) : null}

          <section className="rounded-2xl border border-white/15 bg-black/35 px-4 py-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
              Consignes de match
            </p>
            {instructions.trim() ? (
              <p className="mt-3 whitespace-pre-wrap font-[family-name:var(--font-display)] text-[clamp(1.35rem,5.5vw,2.35rem)] font-medium leading-snug tracking-wide text-white">
                {instructions.trim()}
              </p>
            ) : (
              <p className="mt-2 text-sm text-white/45">
                Aucune consigne — renseigne-les sous la compo.
              </p>
            )}
          </section>

          {captainName ? (
            <section className="rounded-2xl border border-[var(--turf-bright)]/35 bg-[var(--turf)]/15 px-4 py-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
                Capitaine
              </p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-3xl tracking-wide sm:text-4xl">
                {captainName}
              </p>
            </section>
          ) : null}

          <section className="rounded-2xl border border-white/15 bg-black/35 px-4 py-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
              Tireurs · coups arrêtés
            </p>
            {takers.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {takers.map((t) => (
                  <li key={`${t.context}-${t.side}-${t.name}`}>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/50">
                      {t.context} · {t.side}
                    </p>
                    <p className="mt-0.5 text-2xl font-semibold leading-tight sm:text-3xl">
                      {t.name}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-white/45">
                Aucun tireur choisi — renseigne-les dans Coups arrêtés
                (Composition).
              </p>
            )}
          </section>

          {cornerLines.length > 0 ? (
            <section>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
                Corner · schéma
              </p>
              <ul className="mt-2 space-y-1.5">
                {cornerLines.map((line) => (
                  <li key={line} className="text-lg font-medium text-white/90">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {fkLines.length > 0 ? (
            <section>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
                Coup franc · schéma
              </p>
              <ul className="mt-2 space-y-1.5">
                {fkLines.map((line) => (
                  <li key={line} className="text-lg font-medium text-white/90">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {starters.length > 0 ? (
            <section>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
                Titulaires · {starters.length}
              </p>
              <PlayerRows
                players={starters}
                kitColor={kitColor}
                numberColor={numberColor}
              />
            </section>
          ) : null}

          {substitutes.length > 0 ? (
            <section>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--turf-bright)]">
                Remplaçants · {substitutes.length}
              </p>
              <PlayerRows
                players={substitutes}
                kitColor={kitColor}
                numberColor={numberColor}
              />
            </section>
          ) : null}
        </div>
      </div>

      <footer className="relative z-20 shrink-0 border-t border-white/10 bg-[#030c08] px-3 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="tap-scale min-h-12 w-full rounded-2xl text-sm font-bold text-[var(--ink)]"
          style={{ backgroundColor: "var(--turf-bright)" }}
        >
          Fermer
        </button>
      </footer>
    </div>
  );
}
