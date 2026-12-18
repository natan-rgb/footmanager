import type { MatchSheet, MatchSheetPlayer, Player } from "@/lib/types";

const KEY = "footmanager_offline_v1";

export type OfflineMatchSnapshot = {
  sheet: MatchSheet;
  selections: MatchSheetPlayer[];
};

export type OfflineCache = {
  version: 1;
  updatedAt: string;
  teamName: string;
  players: Player[];
  matches: OfflineMatchSnapshot[];
};

function read(): OfflineCache | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineCache;
  } catch {
    return null;
  }
}

function write(cache: OfflineCache) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // quota — ignore
  }
}

export function readOfflineCache(): OfflineCache | null {
  return read();
}

export function isLikelyOffline(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.onLine === false;
}

/** Met à jour l’effectif en cache offline. */
export function cacheOfflinePlayers(teamName: string, players: Player[]) {
  const prev = read();
  write({
    version: 1,
    updatedAt: new Date().toISOString(),
    teamName: teamName || prev?.teamName || "Mon équipe",
    players,
    matches: prev?.matches ?? [],
  });
}

/** Ajoute / met à jour une feuille pour consultation hors ligne. */
export function cacheOfflineMatch(
  teamName: string,
  sheet: MatchSheet,
  selections: MatchSheetPlayer[],
) {
  const prev = read();
  const players = prev?.players ?? [];
  const others = (prev?.matches ?? []).filter((m) => m.sheet.id !== sheet.id);
  const next: OfflineCache = {
    version: 1,
    updatedAt: new Date().toISOString(),
    teamName: teamName || prev?.teamName || "Mon équipe",
    players,
    matches: [{ sheet, selections }, ...others].slice(0, 8),
  };
  write(next);
}

export function getOfflineMatch(matchId: string): OfflineMatchSnapshot | null {
  const cache = read();
  return cache?.matches.find((m) => m.sheet.id === matchId) ?? null;
}
