"use client";

import { useEffect, useState } from "react";

type VictoryBadgeProps = {
  open: boolean;
  scoreLabel: string;
  opponent: string;
  onDone: () => void;
};

function isDesktopFunOk() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(min-width: 1024px)").matches &&
    window.matchMedia("(hover: hover)").matches &&
    window.matchMedia("(pointer: fine)").matches &&
    window.matchMedia("(prefers-reduced-motion: no-preference)").matches
  );
}

/** Micro badge victoire — 1re saisie d’une victoire, desktop only. */
export function VictoryBadge({
  open,
  scoreLabel,
  opponent,
  onDone,
}: VictoryBadgeProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    if (!isDesktopFunOk()) {
      onDone();
      return;
    }
    setVisible(true);
    const t = window.setTimeout(onDone, 2400);
    return () => window.clearTimeout(t);
  }, [open, onDone]);

  if (!visible) return null;

  return (
    <div
      className="victory-badge-root pointer-events-none fixed inset-0 z-[80] flex items-center justify-center"
      role="status"
      aria-live="polite"
    >
      <div className="victory-badge-card pointer-events-auto mx-4 flex max-w-sm flex-col items-center gap-2 rounded-[1.5rem] border border-[var(--turf-bright)]/40 bg-[var(--panel-solid)] px-8 py-7 text-center shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
        <span className="victory-badge-seal inline-flex h-16 w-16 items-center justify-center rounded-full bg-[var(--turf-bright)] font-[family-name:var(--font-display)] text-2xl font-bold text-[var(--ink)]">
          V
        </span>
        <p className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white">
          Victoire
        </p>
        <p className="text-sm text-[var(--mist)]">
          {scoreLabel}
          {opponent ? ` vs ${opponent}` : ""}
        </p>
        <button
          type="button"
          onClick={onDone}
          className="mt-1 text-xs font-semibold text-[var(--turf-bright)]"
        >
          Continuer
        </button>
      </div>
    </div>
  );
}
