"use client";

import { useCallback, useEffect, useState } from "react";
import {
  downloadBackupFile,
  formatBackupDate,
  readBackupMeta,
  runAutoBackup,
  type BackupMeta,
} from "@/lib/backup";
import { toastError, toastSuccess } from "@/lib/toast";

/** Panneau Club : état + export manuel (la sauvegarde auto tourne via AutoBackupRunner). */
export function AutoBackup({ compact = false }: { compact?: boolean }) {
  const [meta, setMeta] = useState<BackupMeta | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshMeta = useCallback(() => {
    setMeta(readBackupMeta());
  }, []);

  useEffect(() => {
    refreshMeta();
    function onUpdated() {
      refreshMeta();
    }
    window.addEventListener("auto-backup-updated", onUpdated);
    return () => window.removeEventListener("auto-backup-updated", onUpdated);
  }, [refreshMeta]);

  async function handleForceBackup() {
    setBusy(true);
    setError(null);
    const result = await runAutoBackup({ force: true });
    if (result.error) {
      setError(result.error);
      toastError(result.error);
    } else {
      setMeta(result.meta);
      toastSuccess("Sauvegarde enregistrée dans ce navigateur.");
      window.dispatchEvent(new Event("auto-backup-updated"));
    }
    setBusy(false);
  }

  async function handleDownload() {
    setBusy(true);
    setError(null);
    const { error: err } = await downloadBackupFile();
    if (err) {
      setError(err);
      toastError(err);
    } else {
      refreshMeta();
      toastSuccess("Fichier JSON téléchargé.");
    }
    setBusy(false);
  }

  if (compact) {
    return (
      <p className="text-xs text-[var(--mist)]">
        {meta
          ? `Sauvegarde auto : ${formatBackupDate(meta.createdAt)} (${meta.rowCount} lignes)`
          : "Sauvegarde auto en cours…"}
      </p>
    );
  }

  return (
    <section className="surface-card space-y-4 p-4 sm:p-5">
      <div>
        <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
          Sauvegarde des données
        </p>
        <p className="text-xs text-[var(--mist)] sm:text-sm">
          Copie automatique dans ce téléphone / navigateur (toutes les 6 h,
          dès que tu ouvres l’app). Tu peux aussi télécharger un fichier JSON.
        </p>
      </div>

      {meta ? (
        <p className="text-sm text-white">
          Dernière sauvegarde :{" "}
          <span className="text-[var(--turf-bright)]">
            {formatBackupDate(meta.createdAt)}
          </span>
          <span className="text-[var(--mist)]">
            {" "}
            · {meta.rowCount} lignes · {meta.tables.length} tables
          </span>
        </p>
      ) : (
        <p className="text-sm text-[var(--mist)]">Aucune sauvegarde locale encore.</p>
      )}

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleForceBackup()}
          className="min-h-11 rounded-xl border border-white/20 px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          Sauvegarder maintenant
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDownload()}
          className="min-h-11 rounded-xl bg-[var(--turf-bright)] px-4 text-sm font-bold text-[var(--ink)] disabled:opacity-40"
        >
          Télécharger JSON
        </button>
      </div>
    </section>
  );
}
