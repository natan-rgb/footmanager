"use client";

import { useEffect, useState } from "react";
import { DEFAULT_KIT_COLOR } from "@/lib/kit-colors";
import { fetchTeamProfile } from "@/lib/team";

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return null;
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return { r, g, b };
}

/** Fond club avec taches radiales (couleur maillot). */
function clubBackground(kitColor: string) {
  const rgb = hexToRgb(kitColor) ?? hexToRgb(DEFAULT_KIT_COLOR)!;
  const strong = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.5)`;
  const mid = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.32)`;
  const deep = `rgba(${Math.round(rgb.r * 0.4)}, ${Math.round(rgb.g * 0.4)}, ${Math.round(rgb.b * 0.48)}, 0.62)`;
  const baseTop = `rgb(${Math.round(rgb.r * 0.1 + 5)}, ${Math.round(rgb.g * 0.1 + 10)}, ${Math.round(rgb.b * 0.1 + 14)})`;
  const baseMid = `rgb(${Math.round(rgb.r * 0.07 + 6)}, ${Math.round(rgb.g * 0.07 + 14)}, ${Math.round(rgb.b * 0.07 + 20)})`;
  const baseBottom = `rgb(${Math.round(rgb.r * 0.04 + 3)}, ${Math.round(rgb.g * 0.04 + 8)}, ${Math.round(rgb.b * 0.04 + 11)})`;

  return [
    `radial-gradient(ellipse 110% 72% at 18% -8%, ${strong}, transparent 58%)`,
    `radial-gradient(ellipse 70% 50% at 100% 100%, ${mid}, transparent 55%)`,
    `radial-gradient(ellipse 55% 45% at 0% 90%, ${deep}, transparent 52%)`,
    `linear-gradient(168deg, ${baseTop} 0%, ${baseMid} 46%, ${baseBottom} 100%)`,
  ].join(",");
}

/** Fond de l’app teinté avec la couleur du maillot du club. */
export function ClubBackground() {
  const [kitColor, setKitColor] = useState(DEFAULT_KIT_COLOR);

  useEffect(() => {
    void fetchTeamProfile().then((profile) => {
      if (profile.kitColor) setKitColor(profile.kitColor);
    });

    function onKitUpdate(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setKitColor(detail);
    }

    window.addEventListener("team-kit-updated", onKitUpdate);
    return () => window.removeEventListener("team-kit-updated", onKitUpdate);
  }, []);

  const background = clubBackground(kitColor);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--club-bg", background);
    root.style.setProperty("--kit-color", kitColor);
    return () => {
      root.style.removeProperty("--club-bg");
      root.style.removeProperty("--kit-color");
    };
  }, [background, kitColor]);

  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10"
      style={{ background }}
      aria-hidden
    />
  );
}
