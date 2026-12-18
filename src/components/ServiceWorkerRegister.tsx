"use client";

import { useEffect } from "react";

/** Enregistre le service worker pour le mode hors ligne. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const register = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      } catch {
        // silencieux — PWA non bloquante
      }
    };

    void register();
  }, []);

  return null;
}
