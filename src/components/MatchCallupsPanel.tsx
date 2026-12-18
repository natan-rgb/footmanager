"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  buildCallupShareText,
  CALLUP_STATUS_LABELS,
  fetchMatchCallups,
  nextCallupStatus,
  removeCallup,
  updateCallupStatus,
  upsertCallup,
  type CallupStatus,
  type MatchCallup,
} from "@/lib/callups";
import { sharePreferWhatsApp, shareResultMessage } from "@/lib/share";
import { toastError, toastInfo, toastSuccess } from "@/lib/toast";
import { supabase } from "@/lib/supabase/client";
import {
  isPlayerUnavailable,
  POSITION_LABELS,
  type Player,
} from "@/lib/types";

type Props = {
  matchId: string;
  teamName: string;
  opponent: string;
  matchDate: string | null;
  pitchName: string | null;
  venueLabel: string;
  durationMinutes: number;
  callupInfo: string;
  players: Player[];
  onCallupInfoSaved?: (value: string) => void;
};

function statusStyle(status: CallupStatus) {
  switch (status) {
    case "confirme":
      return "border-[var(--turf-bright)]/40 bg-[var(--turf)]/20 text-[var(--turf-bright)]";
    case "forfait":
      return "border-red-400/40 bg-red-500/15 text-red-200";
    default:
      return "border-amber-400/40 bg-amber-500/15 text-amber-100";
  }
}

export function MatchCallupsPanel({
  matchId,
  teamName,
  opponent,
  matchDate,
  pitchName,
  venueLabel,
  durationMinutes,
  callupInfo: callupInfoProp,
  players,
  onCallupInfoSaved,
}: Props) {
  const [callups, setCallups] = useState<MatchCallup[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [callupInfo, setCallupInfo] = useState(callupInfoProp);

  useEffect(() => {
    setCallupInfo(callupInfoProp);
  }, [callupInfoProp]);

  const load = useCallback(async () => {
    setError(null);
    const { callups: data, error: err } = await fetchMatchCallups(matchId);
    if (err) setError(err);
    else setCallups(data);
    setLoading(false);
  }, [matchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const calledIds = useMemo(
    () => new Set(callups.map((c) => c.player_id)),
    [callups],
  );

  const counts = useMemo(() => {
    let convoque = 0;
    let confirme = 0;
    let forfait = 0;
    for (const c of callups) {
      if (c.status === "confirme") confirme += 1;
      else if (c.status === "forfait") forfait += 1;
      else convoque += 1;
    }
    return { total: callups.length, convoque, confirme, forfait };
  }, [callups]);

  const availableToAdd = useMemo(() => {
    const q = query
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    return players
      .filter((p) => !calledIds.has(p.id))
      .filter((p) => {
        if (!q) return true;
        const name = p.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
        return name.includes(q) || String(p.jersey_number).includes(q);
      })
      .sort((a, b) => a.jersey_number - b.jersey_number);
  }, [players, calledIds, query]);

  const sortedCallups = useMemo(() => {
    return [...callups].sort((a, b) => {
      const order = { confirme: 0, convoque: 1, forfait: 2 } as const;
      const ao = order[a.status];
      const bo = order[b.status];
      if (ao !== bo) return ao - bo;
      const an = a.player?.jersey_number ?? 99;
      const bn = b.player?.jersey_number ?? 99;
      return an - bn;
    });
  }, [callups]);

  async function handleAdd(player: Player) {
    setSavingId(player.id);
    setError(null);
    const { callup, error: err } = await upsertCallup({
      matchId,
      playerId: player.id,
      status: "convoque",
    });
    if (err) setError(err);
    else if (callup) {
      setCallups((prev) => [...prev, callup]);
    }
    setSavingId(null);
  }

  async function handleCycleStatus(callup: MatchCallup) {
    const next = nextCallupStatus(callup.status);
    setSavingId(callup.id);
    setError(null);
    setCallups((prev) =>
      prev.map((c) => (c.id === callup.id ? { ...c, status: next } : c)),
    );
    const { error: err } = await updateCallupStatus(callup.id, next);
    if (err) {
      setError(err);
      setCallups((prev) =>
        prev.map((c) =>
          c.id === callup.id ? { ...c, status: callup.status } : c,
        ),
      );
    }
    setSavingId(null);
  }

  async function handleRemove(callup: MatchCallup) {
    setSavingId(callup.id);
    setError(null);
    const { error: err } = await removeCallup(callup.id);
    if (err) setError(err);
    else setCallups((prev) => prev.filter((c) => c.id !== callup.id));
    setSavingId(null);
  }

  async function handleSaveCallupInfo() {
    setSavingInfo(true);
    setError(null);
    const value = callupInfo.trim();
    const { error: err } = await supabase
      .from("match_sheets")
      .update({
        callup_info: value,
        updated_at: new Date().toISOString(),
      })
      .eq("id", matchId);

    if (err) setError(err.message);
    else {
      setCallupInfo(value);
      onCallupInfoSaved?.(value);
      toastSuccess("Infos match enregistrées.");
    }
    setSavingInfo(false);
  }

  async function handleShare() {
    setError(null);
    if (callups.length === 0) {
      toastInfo("Ajoute au moins un joueur convoqué avant de partager.");
      return;
    }
    // Sauve les infos avant le partage si besoin
    if (callupInfo.trim() !== (callupInfoProp ?? "").trim()) {
      await handleSaveCallupInfo();
    }
    const text = buildCallupShareText({
      teamName,
      opponent,
      matchDate,
      pitchName,
      venueLabel,
      durationMinutes,
      callupInfo,
      callups,
    });
    const result = await sharePreferWhatsApp({
      title: `Convocation · ${teamName}`,
      text,
    });
    const message = shareResultMessage(result);
    if (message) toastSuccess(message);
    if (result === "unavailable") {
      setError("Partage indisponible sur cet appareil.");
      toastError("Partage indisponible sur cet appareil.");
    }
  }

  async function handleAddSquadAvailable() {
    const toAdd = players.filter(
      (p) => !calledIds.has(p.id) && !isPlayerUnavailable(p),
    );
    if (toAdd.length === 0) {
      toastInfo("Tous les joueurs disponibles sont déjà convoqués.");
      return;
    }
    setError(null);
    for (const player of toAdd) {
      const { callup, error: err } = await upsertCallup({
        matchId,
        playerId: player.id,
        status: "convoque",
      });
      if (err) {
        setError(err);
        break;
      }
      if (callup) {
        setCallups((prev) =>
          prev.some((c) => c.player_id === player.id)
            ? prev
            : [...prev, callup],
        );
      }
    }
  }

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement des convocations…</p>;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      <section className="surface-card space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
              Infos match
            </p>
            <p className="text-xs text-[var(--mist)] sm:text-sm">
              Heure, RDV, tenue, parking… inclus dans le WhatsApp
            </p>
          </div>
          <button
            type="button"
            disabled={savingInfo}
            onClick={() => void handleSaveCallupInfo()}
            className="tap-scale shrink-0 min-h-11 rounded-xl bg-[var(--turf-bright)] px-3 text-xs font-bold text-[var(--ink)] disabled:opacity-40 sm:px-4 sm:text-sm"
          >
            {savingInfo ? "…" : "Sauver"}
          </button>
        </div>
        <textarea
          value={callupInfo}
          onChange={(e) => setCallupInfo(e.target.value)}
          rows={5}
          placeholder={
            "Ex.\nRDV 13h45 au parking du stade\nCoup d’envoi 15h00\nTenue : maillot domicile + crampons\nApporter gourde + collation"
          }
          className="field min-h-[8rem] w-full resize-y"
        />
      </section>

      <section className="surface-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
              Effectif convoqué
            </p>
            <p className="text-xs text-[var(--mist)] sm:text-sm">
              {counts.total} convoqué{counts.total > 1 ? "s" : ""}
              {counts.confirme > 0 ? ` · ${counts.confirme} confirmé${counts.confirme > 1 ? "s" : ""}` : ""}
              {counts.forfait > 0 ? ` · ${counts.forfait} forfait${counts.forfait > 1 ? "s" : ""}` : ""}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void handleAddSquadAvailable()}
              className="tap-scale min-h-11 rounded-xl border border-white/20 px-4 text-sm font-semibold text-white"
            >
              Convoquer l’effectif dispo
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="tap-scale min-h-11 rounded-xl bg-[var(--turf-bright)] px-4 text-sm font-bold text-[var(--ink)]"
            >
              WhatsApp
            </button>
          </div>
        </div>

        <p className="text-xs text-[var(--mist)]">
          Tape sur le statut pour passer : Convoqué → Confirmé → Forfait.
        </p>

        {sortedCallups.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--line)] px-4 py-8 text-center text-sm text-[var(--mist)]">
            Aucun joueur convoqué pour l’instant.
          </p>
        ) : (
          <ul className="space-y-2">
            {sortedCallups.map((callup) => {
              const player = callup.player;
              const busy = savingId === callup.id;
              return (
                <li
                  key={callup.id}
                  className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2.5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-sm text-[var(--turf-bright)]">
                    {player?.jersey_number ?? "—"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">
                      {player?.name ?? "Joueur"}
                    </p>
                    <p className="text-[11px] text-[var(--mist)]">
                      {player
                        ? POSITION_LABELS[player.position]
                        : "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCycleStatus(callup)}
                    className={`tap-scale shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-40 ${statusStyle(callup.status)}`}
                  >
                    {CALLUP_STATUS_LABELS[callup.status]}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRemove(callup)}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-300/80 transition active:bg-white/10 disabled:opacity-40"
                    aria-label="Retirer de la convocation"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
              Ajouter
            </p>
            <p className="text-xs text-[var(--mist)]">
              Joueurs pas encore convoqués
            </p>
          </div>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrer par nom ou numéro…"
          className="field max-w-xl"
          autoComplete="off"
        />
        {availableToAdd.length === 0 ? (
          <p className="text-sm text-[var(--mist)]">
            {query.trim()
              ? "Aucun joueur ne correspond."
              : "Tout l’effectif est déjà dans la liste."}
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {availableToAdd.map((player) => {
              const busy = savingId === player.id;
              const unavailable = isPlayerUnavailable(player);
              return (
                <li key={player.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAdd(player)}
                    className={`tap-scale flex min-h-12 w-full items-center gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5 text-left transition active:bg-white/5 disabled:opacity-40 ${
                      unavailable ? "opacity-70" : ""
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-sm text-[var(--turf-bright)]">
                      {player.jersey_number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-white">
                        {player.name}
                      </span>
                      <span className="block text-[11px] text-[var(--mist)]">
                        {POSITION_LABELS[player.position]}
                        {unavailable ? " · indisponible" : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-[var(--turf-bright)]">
                      + Convoquer
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
