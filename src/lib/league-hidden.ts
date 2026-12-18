import { normalizeTeamKey } from "@/lib/standings";

const HIDDEN_TEAMS_KEY = "footmanager-league-hidden-teams";

export function readHiddenLeagueTeams(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HIDDEN_TEAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === "string")
      .map(normalizeTeamKey)
      .filter(Boolean);
  } catch {
    return [];
  }
}

function writeHiddenLeagueTeams(keys: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    HIDDEN_TEAMS_KEY,
    JSON.stringify([...new Set(keys)]),
  );
}

export function hideLeagueTeam(name: string) {
  const key = normalizeTeamKey(name);
  if (!key) return readHiddenLeagueTeams();
  const prev = readHiddenLeagueTeams();
  if (prev.includes(key)) return prev;
  const next = [...prev, key];
  writeHiddenLeagueTeams(next);
  return next;
}

export function unhideLeagueTeam(name: string) {
  const key = normalizeTeamKey(name);
  if (!key) return readHiddenLeagueTeams();
  const prev = readHiddenLeagueTeams();
  if (!prev.includes(key)) return prev;
  const next = prev.filter((k) => k !== key);
  writeHiddenLeagueTeams(next);
  return next;
}
