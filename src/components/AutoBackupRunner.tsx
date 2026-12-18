"use client";

import { useEffect } from "react";
import { runAutoBackup } from "@/lib/backup";

function scheduleIdle(fn: () => void, timeoutMs: number) {
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    const id = window.requestIdleCallback(() => fn(), { timeout: timeoutMs });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, Math.min(timeoutMs, 2500));
  return () => window.clearTimeout(id);
}

/** Lance la sauvegarde auto partout (différée pour ne pas freiner le 1er rendu). */
export function AutoBackupRunner() {
  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      void runAutoBackup().then((result) => {
        if (!result.error && !result.skipped) {
          window.dispatchEvent(new Event("auto-backup-updated"));
        }
      });
    };

    const cancelIdle = scheduleIdle(run, 4000);

    function onVisible() {
      if (document.visibilityState !== "visible") return;
      scheduleIdle(run, 2500);
    }

    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      cancelIdle();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
