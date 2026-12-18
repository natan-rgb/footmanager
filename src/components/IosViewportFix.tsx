"use client";

import { useEffect } from "react";

function isAppleTouchDevice() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * Corrige les soucis iPhone / Safari :
 * - mesure le clavier via visualViewport
 * - expose --keyboard-inset / --vv-offset-top / classe .keyboard-open
 * - ramène le champ focusé au-dessus du clavier
 * - limite le “saut” de scroll Safari quand on tape dans un champ
 */
export function IosViewportFix() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const apple = isAppleTouchDevice();
    let focusTimer = 0;
    let blurTimer = 0;

    function setKeyboardInset(px: number) {
      const inset = Math.max(0, Math.round(px));
      root.style.setProperty("--keyboard-inset", `${inset}px`);
      root.classList.toggle("keyboard-open", inset > 64);
    }

    function updateFromViewport() {
      if (!vv) {
        setKeyboardInset(0);
        root.style.setProperty("--vv-offset-top", "0px");
        root.style.setProperty("--app-vvh", `${window.innerHeight}px`);
        return;
      }

      const inset = Math.max(
        0,
        window.innerHeight - vv.height - vv.offsetTop,
      );
      setKeyboardInset(inset);
      root.style.setProperty(
        "--vv-offset-top",
        `${Math.max(0, Math.round(vv.offsetTop))}px`,
      );
      root.style.setProperty("--app-vvh", `${Math.round(vv.height)}px`);
    }

    function scrollFieldIntoView(target: HTMLElement) {
      // Safari déplace souvent le visualViewport : on recentre dans la zone visible
      const rect = target.getBoundingClientRect();
      const viewH = vv?.height ?? window.innerHeight;
      const topPad = 72;
      const bottomPad = 24;
      const visibleBottom = viewH - bottomPad;

      if (rect.top >= topPad && rect.bottom <= visibleBottom) return;

      target.scrollIntoView({
        block: rect.bottom > visibleBottom ? "end" : "center",
        inline: "nearest",
        behavior: "smooth",
      });

      // Sur iOS, un 2e passage après l’anim du clavier
      if (apple) {
        window.setTimeout(() => {
          const r2 = target.getBoundingClientRect();
          const vh = vv?.height ?? window.innerHeight;
          if (r2.bottom > vh - 16 || r2.top < 56) {
            target.scrollIntoView({
              block: "center",
              inline: "nearest",
              behavior: "smooth",
            });
          }
          updateFromViewport();
        }, 120);
      }
    }

    function onFocusIn(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const tag = target.tagName;
      if (
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "SELECT" &&
        !target.isContentEditable
      ) {
        return;
      }

      window.clearTimeout(focusTimer);
      // Clavier iOS ~250–350 ms ; Android souvent plus rapide
      focusTimer = window.setTimeout(
        () => {
          scrollFieldIntoView(target);
          updateFromViewport();
        },
        apple ? 360 : 220,
      );
    }

    function onFocusOut() {
      window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        const active = document.activeElement;
        const stillEditing =
          active instanceof HTMLElement &&
          (active.tagName === "INPUT" ||
            active.tagName === "TEXTAREA" ||
            active.tagName === "SELECT" ||
            active.isContentEditable);
        if (!stillEditing) updateFromViewport();
      }, apple ? 220 : 160);
    }

    updateFromViewport();
    vv?.addEventListener("resize", updateFromViewport);
    vv?.addEventListener("scroll", updateFromViewport);
    window.addEventListener("resize", updateFromViewport);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(blurTimer);
      vv?.removeEventListener("resize", updateFromViewport);
      vv?.removeEventListener("scroll", updateFromViewport);
      window.removeEventListener("resize", updateFromViewport);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      root.classList.remove("keyboard-open");
      root.style.removeProperty("--keyboard-inset");
      root.style.removeProperty("--vv-offset-top");
      root.style.removeProperty("--app-vvh");
    };
  }, []);

  return null;
}
