import { supabase } from "@/lib/supabase/client";

const BACKUP_KEY = "footmanager_auto_backup_v1";
const BACKUP_META_KEY = "footmanager_auto_backup_meta_v1";
const AUTO_BACKUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 h

export type BackupPayload = {
  version: 1;
  createdAt: string;
  tables: Record<string, unknown[]>;
};

export type BackupMeta = {
  createdAt: string;
  tables: string[];
  rowCount: number;
};

async function fetchTable(name: string) {
  const { data, error } = await supabase.from(name).select("*");
  if (error) throw new Error(`${name}: ${error.message}`);
  return (data as unknown[]) ?? [];
}

/** Collecte un snapshot de toutes les données club. */
export async function collectBackup(): Promise<BackupPayload> {
  const tableNames = [
    "players",
    "match_sheets",
    "match_sheet_players",
    "match_callups",
    "team_profile",
    "league_teams",
    "season_objectives",
    "typical_lineups",
    "training_sessions",
    "training_attendance",
  ];

  const tables: Record<string, unknown[]> = {};
  for (const name of tableNames) {
    try {
      tables[name] = await fetchTable(name);
    } catch {
      tables[name] = [];
    }
  }

  return {
    version: 1,
    createdAt: new Date().toISOString(),
    tables,
  };
}

export function readLocalBackup(): BackupPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BackupPayload;
  } catch {
    return null;
  }
}

export function readBackupMeta(): BackupMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BackupMeta;
  } catch {
    return null;
  }
}

function writeLocalBackup(payload: BackupPayload) {
  localStorage.setItem(BACKUP_KEY, JSON.stringify(payload));
  const rowCount = Object.values(payload.tables).reduce(
    (sum, rows) => sum + rows.length,
    0,
  );
  const meta: BackupMeta = {
    createdAt: payload.createdAt,
    tables: Object.keys(payload.tables),
    rowCount,
  };
  localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  return meta;
}

/** Sauvegarde auto dans le navigateur (localStorage). */
export async function runAutoBackup(options?: {
  force?: boolean;
}): Promise<{ meta: BackupMeta; skipped: boolean; error: string | null }> {
  try {
    if (!options?.force) {
      const existing = readBackupMeta();
      if (existing) {
        const age = Date.now() - new Date(existing.createdAt).getTime();
        if (age < AUTO_BACKUP_INTERVAL_MS) {
          return { meta: existing, skipped: true, error: null };
        }
      }
    }
    const payload = await collectBackup();
    const meta = writeLocalBackup(payload);
    return { meta, skipped: false, error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      meta: readBackupMeta() ?? {
        createdAt: new Date().toISOString(),
        tables: [],
        rowCount: 0,
      },
      skipped: false,
      error: message,
    };
  }
}

/** Télécharge un fichier JSON de sauvegarde. */
export async function downloadBackupFile(): Promise<{ error: string | null }> {
  try {
    const payload = await collectBackup();
    writeLocalBackup(payload);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = payload.createdAt.slice(0, 10);
    a.href = url;
    a.download = `footmanager-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export function formatBackupDate(iso: string) {
  try {
    return new Date(iso).toLocaleString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
