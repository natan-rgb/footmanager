"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  TOAST_EVENT,
  type ToastPayload,
  type ToastTone,
} from "@/lib/toast";

type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
};

const TONE_CLASS: Record<ToastTone, string> = {
  success:
    "border-[var(--turf-bright)]/45 bg-[var(--turf)]/20 text-[var(--turf-bright)]",
  error: "border-red-400/50 bg-red-500/15 text-red-100",
  info: "border-[var(--line-strong)] bg-[var(--panel-solid)] text-white",
};

/** Bandeau toast unique — fixe en bas (au-dessus de la nav mobile). */
export function ToastHost() {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef(0);
  const idRef = useRef(0);

  const clear = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setToast(null);
  }, []);

  useEffect(() => {
    function onToast(event: Event) {
      const detail = (event as CustomEvent<ToastPayload>).detail;
      if (!detail?.message?.trim()) return;
      window.clearTimeout(timerRef.current);
      idRef.current += 1;
      const id = idRef.current;
      const tone = detail.tone ?? "info";
      const duration = detail.duration ?? 2800;
      setToast({ id, message: detail.message.trim(), tone });
      timerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, duration);
    }

    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!toast) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.85rem+env(safe-area-inset-bottom))] z-[90] flex justify-center px-3 md:bottom-6"
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={clear}
        className={`pointer-events-auto max-w-lg rounded-2xl border px-4 py-3 text-left text-sm font-semibold shadow-[0_12px_40px_rgba(0,0,0,0.35)] ${TONE_CLASS[toast.tone]}`}
      >
        {toast.message}
      </button>
    </div>
  );
}
