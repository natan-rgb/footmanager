"use client";

import { useEffect } from "react";

/** Enregistre le service worker pour le mode hors ligne. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    // En dev, le SW cache le HTML et provoque de faux écarts d’hydratation.
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const reg of regs) void reg.unregister();
      });
      return;
    }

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
