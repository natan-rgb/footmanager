"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CardIcon } from "@/components/CardIcon";
import { restorePlayerToSlot } from "@/lib/injuries";
import {
  composePlayerName,
  playerDisplayName,
} from "@/lib/player-profile";
import {
  fetchPlayingTimeStats,
  formatMinutes,
  getNeedsPlayIds,
} from "@/lib/playing-time";
import {
  cacheOfflinePlayers,
  isLikelyOffline,
  readOfflineCache,
} from "@/lib/offline-cache";
import { sharePreferWhatsApp, shareResultMessage } from "@/lib/share";
import { toastError, toastInfo, toastSuccess } from "@/lib/toast";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import { removePlayersFromTypicalLineups } from "@/lib/typical-lineup";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  isPlayerIll,
  isPlayerInjured,
  isPlayerSuspended,
  isPlayerUnavailable,
  type Player,
  type PlayerPosition,
  type PreferredFoot,
} from "@/lib/types";

type FormState = {
  first_name: string;
  last_name: string;
  positionText: string;
  jersey_number: string;
  footText: string;
  parent_phone_1: string;
  parent_phone_2: string;
  medical_notes: string;
};

type EditStatus = "disponible" | "jaune" | "suspendu" | "blesse" | "malade";

const STATUS_LABELS: Record<EditStatus, string> = {
  disponible: "Disponible",
  jaune: "Jaune",
  suspendu: "Suspendu",
  blesse: "Blessé",
  malade: "Malade",
};

const emptyForm: FormState = {
  first_name: "",
  last_name: "",
  positionText: "Milieu",
  jersey_number: "",
  footText: "Droit",
  parent_phone_1: "",
  parent_phone_2: "",
  medical_notes: "",
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parsePosition(text: string): PlayerPosition | null {
  const t = normalizeText(text);
  if (!t) return null;
  if (t === "gb" || t.startsWith("gard")) return "GB";
  if (t === "def" || t.startsWith("defen")) return "DEF";
  if (t === "mil" || t.startsWith("milieu")) return "MIL";
  if (t === "att" || t.startsWith("attaq")) return "ATT";
  return null;
}

function parseFoot(text: string): PreferredFoot | null {
  const t = normalizeText(text);
  if (!t) return null;
  if (t.startsWith("g")) return "gauche";
  if (t.includes("ambi") || t.startsWith("a")) return "ambidextre";
  if (t.startsWith("d")) return "droit";
  return null;
}

function parseStatus(text: string): EditStatus | null {
  const t = normalizeText(text);
  if (!t) return null;
  if (t.startsWith("dispo") || t === "ok") return "disponible";
  if (t.includes("jaune") || t === "j") return "jaune";
  if (t.includes("suspend")) return "suspendu";
  if (t.includes("bless")) return "blesse";
  if (t.includes("malad")) return "malade";
  return null;
}

export function PlayersManager() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const [edit, setEdit] = useState<{
    id: string;
    name: string;
    jersey_number: string;
    footText: string;
    statusText: string;
    statusMatches: string;
    yellowCards: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [autoSaved, setAutoSaved] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  /** Joueurs avec le moins de minutes → badge « À faire jouer » */
  const [needsPlayIds, setNeedsPlayIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [minutesByPlayer, setMinutesByPlayer] = useState<Map<string, number>>(
    () => new Map(),
  );
  const editingId = edit?.id ?? null;
  const editRef = useRef(edit);
  editRef.current = edit;
  const playersRef = useRef(players);
  playersRef.current = players;
  const skipAutoSaveRef = useRef(false);

  const filteredPlayers = useMemo(() => {
    const q = query
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    if (!q) return players;
    return players.filter((p) => {
      const name = playerDisplayName(p)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      const jersey = String(p.jersey_number ?? "");
      return name.includes(q) || jersey.includes(q);
    });
  }, [players, query]);

  function statusFromPlayer(player: Player): {
    status: EditStatus;
    statusMatches: string;
    yellowCards: string;
  } {
    if (isPlayerInjured(player)) {
      return {
        status: "blesse",
        statusMatches: String(player.injury_remaining_matches || 3),
        yellowCards: String(player.yellow_cards ?? 0),
      };
    }
    if (isPlayerIll(player)) {
      return {
        status: "malade",
        statusMatches: String(player.illness_remaining_matches || 3),
        yellowCards: String(player.yellow_cards ?? 0),
      };
    }
    if (isPlayerSuspended(player)) {
      return {
        status: "suspendu",
        statusMatches: String(player.suspension_remaining_matches || 1),
        yellowCards: "0",
      };
    }
    if ((player.yellow_cards ?? 0) > 0) {
      return {
        status: "jaune",
        statusMatches: "1",
        yellowCards: String(player.yellow_cards),
      };
    }
    return { status: "disponible", statusMatches: "1", yellowCards: "0" };
  }

  const loadPlayers = useCallback(async () => {
    setError(null);
    const [{ data, error: err }, profile] = await Promise.all([
      supabase
        .from("players")
        .select("*")
        .order("jersey_number", { ascending: true }),
      fetchTeamProfile(),
    ]);

    if (err) {
      const cached = readOfflineCache();
      if (cached?.players.length && (isLikelyOffline() || cached.players.length > 0)) {
        setPlayers(cached.players);
        toastInfo("Mode hors ligne — effectif en cache");
        setError(null);
      } else {
        setError(err.message);
        setPlayers([]);
      }
    } else {
      const list = (data as Player[]) ?? [];
      setPlayers(list);
      cacheOfflinePlayers(profile.name, list);
    }
    setLoading(false);

    // Pastilles après le 1er rendu — évite de freiner tablette / mobile
    void fetchPlayingTimeStats().then((timeStats) => {
      if (!timeStats.error) {
        setNeedsPlayIds(getNeedsPlayIds(timeStats.players, 5));
        setMinutesByPlayer(
          new Map(timeStats.players.map((p) => [p.playerId, p.minutes])),
        );
      } else {
        setNeedsPlayIds(new Set());
        setMinutesByPlayer(new Map());
      }
    });
  }, []);

  useEffect(() => {
    void loadPlayers();
  }, [loadPlayers]);

  useEffect(() => {
    function onToggleAdd() {
      if (editRef.current) return;
      setShowForm((v) => !v);
    }
    window.addEventListener("effectif-toggle-add", onToggleAdd);
    return () => window.removeEventListener("effectif-toggle-add", onToggleAdd);
  }, []);

  function startEdit(player: Player) {
    const status = statusFromPlayer(player);
    skipAutoSaveRef.current = true;
    setAutoSaved(false);
    setEdit({
      id: player.id,
      name: player.name ?? "",
      jersey_number: String(player.jersey_number ?? ""),
      footText: FOOT_LABELS[player.preferred_foot] ?? "Droit",
      statusText: STATUS_LABELS[status.status],
      statusMatches: status.statusMatches,
      yellowCards: status.yellowCards,
    });
    requestAnimationFrame(() => {
      skipAutoSaveRef.current = false;
    });
  }

  function cancelEdit() {
    skipAutoSaveRef.current = true;
    setEdit(null);
    setAutoSaved(false);
  }

  async function savePlayerEdit(options?: { keepOpen?: boolean }) {
    const current = editRef.current;
    if (!current) return;

    const foot = parseFoot(current.footText);
    const status = parseStatus(current.statusText);
    if (!foot || !status) {
      // Texte incomplet : on attend la suite de la saisie
      return;
    }

    const jersey = Number(current.jersey_number);
    if (
      !current.name.trim() ||
      !Number.isInteger(jersey) ||
      jersey < 1 ||
      jersey > 99
    ) {
      setError("Nom requis et numéro de maillot entre 1 et 99.");
      return;
    }

    const taken = playersRef.current.some(
      (p) => p.id !== current.id && p.jersey_number === jersey,
    );
    if (taken) {
      setError(`Le numéro ${jersey} est déjà pris.`);
      return;
    }

    setSaving(true);
    setError(null);
    setAutoSaved(false);

    const duration = Math.max(
      1,
      Math.min(
        status === "blesse" || status === "malade" ? 30 : 8,
        Number(current.statusMatches) || 1,
      ),
    );
    const yellows = Math.max(0, Math.min(99, Number(current.yellowCards) || 0));

    const statusPayload =
      status === "blesse"
        ? {
            injury_remaining_matches: duration,
            illness_remaining_matches: 0,
            suspension_remaining_matches: 0,
            yellow_cards: yellows,
          }
        : status === "malade"
          ? {
              injury_remaining_matches: 0,
              illness_remaining_matches: duration,
              suspension_remaining_matches: 0,
              yellow_cards: yellows,
            }
          : status === "suspendu"
            ? {
                injury_remaining_matches: 0,
                illness_remaining_matches: 0,
                suspension_remaining_matches: duration,
                yellow_cards: yellows,
              }
            : status === "jaune"
              ? {
                  injury_remaining_matches: 0,
                  illness_remaining_matches: 0,
                  suspension_remaining_matches: 0,
                  yellow_cards: Math.max(1, yellows),
                }
              : {
                  injury_remaining_matches: 0,
                  illness_remaining_matches: 0,
                  suspension_remaining_matches: 0,
                  yellow_cards: 0,
                };

    const previous = playersRef.current.find((p) => p.id === current.id);
    const wasInjured = previous ? isPlayerInjured(previous) : false;
    const wasSuspended = previous ? isPlayerSuspended(previous) : false;
    const becomesSuspended =
      status === "suspendu" &&
      (statusPayload.suspension_remaining_matches ?? 0) > 0 &&
      !wasSuspended;

    const { error: err } = await supabase
      .from("players")
      .update({
        name: current.name.trim(),
        jersey_number: jersey,
        preferred_foot: foot,
        ...statusPayload,
        updated_at: new Date().toISOString(),
      })
      .eq("id", current.id);

    if (err) setError(err.message);
    else {
      if (
        wasInjured &&
        statusPayload.injury_remaining_matches === 0 &&
        previous
      ) {
        await restorePlayerToSlot({
          ...previous,
          injury_remaining_matches: 0,
        });
      }
      if (becomesSuspended) {
        const { removedCount } = await removePlayersFromTypicalLineups([
          current.id,
        ]);
        if (removedCount > 0) {
          toastInfo(
            `${current.name.trim()} retiré de l’onze type (carton rouge) — 1 joueur en moins.`,
          );
        }
      }
      if (options?.keepOpen) {
        setAutoSaved(true);
        await loadPlayers();
      } else {
        cancelEdit();
        await loadPlayers();
      }
    }
    setSaving(false);
  }

  useEffect(() => {
    if (!edit || skipAutoSaveRef.current) return;
    const timer = window.setTimeout(() => {
      void savePlayerEdit({ keepOpen: true });
    }, 650);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce on edit snapshot
  }, [edit]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const jersey = Number(form.jersey_number);
    const position = parsePosition(form.positionText);
    const foot = parseFoot(form.footText);
    const first = form.first_name.trim();
    const last = form.last_name.trim();
    if ((!first && !last) || !Number.isInteger(jersey) || jersey < 1 || jersey > 99) {
      setError("Prénom ou nom requis, et numéro de maillot entre 1 et 99.");
      setSaving(false);
      return;
    }
    if (!position) {
      setError("Poste : Gardien, Défenseur, Milieu ou Attaquant.");
      setSaving(false);
      return;
    }
    if (!foot) {
      setError("Pied fort : Droit, Gauche ou Ambidextre.");
      setSaving(false);
      return;
    }

    const displayName = composePlayerName(first, last);
    const payload = {
      first_name: first,
      last_name: last,
      name: displayName,
      position,
      jersey_number: jersey,
      preferred_foot: foot,
      parent_phone_1: form.parent_phone_1.trim(),
      parent_phone_2: form.parent_phone_2.trim(),
      medical_notes: form.medical_notes.trim(),
      updated_at: new Date().toISOString(),
    };

    const { error: err } = await supabase.from("players").insert(payload);
    if (err) setError(err.message);
    else {
      setForm(emptyForm);
      setShowForm(false);
      await loadPlayers();
    }

    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm("Supprimer ce joueur ?")) return;
    setError(null);
    const { error: err } = await supabase.from("players").delete().eq("id", id);
    if (err) setError(err.message);
    else {
      if (editingId === id) cancelEdit();
      await loadPlayers();
    }
  }

  function buildRosterShareText() {
    const lines = players.map(
      (p) =>
        `N°${p.jersey_number} ${playerDisplayName(p)} — ${POSITION_LABELS[p.position]} · ${p.goals ?? 0} buts · ${p.assists ?? 0} passe d.`,
    );
    return [`Effectif FootManager (${players.length} joueurs)`, "", ...lines].join(
      "\n",
    );
  }

  async function handleShare() {
    if (players.length === 0) {
      toastInfo("Aucun joueur à partager.");
      return;
    }
    setError(null);
    const result = await sharePreferWhatsApp({
      title: "Effectif FootManager",
      text: buildRosterShareText(),
    });
    if (result === "unavailable") {
      setError("Partage indisponible sur cet appareil.");
      toastError("Partage indisponible sur cet appareil.");
      return;
    }
    const message = shareResultMessage(result);
    if (message) toastSuccess(message);
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <p className="text-sm text-[var(--mist)]">
          {query.trim()
            ? `${filteredPlayers.length} / ${players.length} joueur${players.length !== 1 ? "s" : ""}`
            : `${players.length} joueur${players.length !== 1 ? "s" : ""} dans l'effectif`}
          {showForm ? " · formulaire ouvert" : ""}
        </p>
        <button
          type="button"
          onClick={() => void handleShare()}
          disabled={loading || players.length === 0}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--turf-bright)]/50 px-3.5 py-2 text-sm font-semibold text-[var(--turf-bright)] disabled:opacity-40 sm:min-h-0"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <path d="m8.6 13.5 6.8 4" />
            <path d="m15.4 6.5-6.8 4" />
          </svg>
          Partager
        </button>
      </div>
      {players.length > 0 && (
        <label className="flex max-w-xl flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Filtrer
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom ou numéro…"
            autoComplete="off"
            className="field !py-2.5"
          />
        </label>
      )}
      {showForm && (
      <form
        onSubmit={handleSubmit}
        className="panel !p-3.5 grid gap-3 sm:grid-cols-2 sm:!p-4 lg:grid-cols-3"
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Prénom
          </span>
          <input
            value={form.first_name}
            onChange={(e) =>
              setForm((f) => ({ ...f, first_name: e.target.value }))
            }
            placeholder="Prénom"
            autoComplete="given-name"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Nom
          </span>
          <input
            value={form.last_name}
            onChange={(e) =>
              setForm((f) => ({ ...f, last_name: e.target.value }))
            }
            placeholder="Nom"
            autoComplete="family-name"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            N° maillot
          </span>
          <input
            required
            type="number"
            min={1}
            max={99}
            value={form.jersey_number}
            onChange={(e) =>
              setForm((f) => ({ ...f, jersey_number: e.target.value }))
            }
            placeholder="10"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Poste préféré
          </span>
          <input
            required
            value={form.positionText}
            onChange={(e) =>
              setForm((f) => ({ ...f, positionText: e.target.value }))
            }
            placeholder="Gardien, Défenseur…"
            autoComplete="off"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Pied fort
          </span>
          <input
            required
            value={form.footText}
            onChange={(e) =>
              setForm((f) => ({ ...f, footText: e.target.value }))
            }
            placeholder="Droit, Gauche…"
            autoComplete="off"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            N° parent 1
          </span>
          <input
            type="tel"
            inputMode="tel"
            value={form.parent_phone_1}
            onChange={(e) =>
              setForm((f) => ({ ...f, parent_phone_1: e.target.value }))
            }
            placeholder="06 …"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            N° parent 2
          </span>
          <input
            type="tel"
            inputMode="tel"
            value={form.parent_phone_2}
            onChange={(e) =>
              setForm((f) => ({ ...f, parent_phone_2: e.target.value }))
            }
            placeholder="06 …"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Possible maladie / notes médicales
          </span>
          <textarea
            value={form.medical_notes}
            onChange={(e) =>
              setForm((f) => ({ ...f, medical_notes: e.target.value }))
            }
            rows={3}
            placeholder="Allergies, asthme…"
            className="field min-h-[4.5rem] resize-y"
          />
        </label>

        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
          <button
            type="submit"
            disabled={saving || Boolean(editingId)}
            className="btn-primary flex-1 disabled:opacity-60 sm:max-w-xs"
          >
            {saving && !editingId ? "Enregistrement…" : "Ajouter"}
          </button>
        </div>
      </form>
      )}

      {error && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-[var(--mist)]">Chargement de l&apos;effectif…</p>
      ) : players.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center text-[var(--mist)]">
          Aucun joueur pour l&apos;instant. Clique sur{" "}
          <span className="text-white">+ Ajouter</span> pour commencer.
        </p>
      ) : filteredPlayers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-10 text-center text-sm text-[var(--mist)]">
          Aucun joueur ne correspond à « {query.trim()} ».
        </p>
      ) : (
        <>
        <ul className="grid gap-2 md:grid-cols-2 md:gap-2.5 xl:grid-cols-3">
          {filteredPlayers.map((player) => {
            const stats = {
              goals: player.goals ?? 0,
              assists: player.assists ?? 0,
            };
            const isEditing = editingId === player.id;
            return (
              <li
                key={player.id}
                className={`surface-card p-2.5 sm:p-3.5 ${
                  isEditing
                    ? "border-[var(--turf-bright)]/35 bg-[var(--turf)]/15"
                    : isPlayerInjured(player)
                      ? "border-orange-400/30 bg-orange-500/10"
                      : isPlayerIll(player)
                        ? "border-violet-400/30 bg-violet-500/10"
                        : isPlayerSuspended(player)
                          ? "border-red-400/30 bg-red-500/10"
                          : ""
                }`}
              >
                <div className="flex items-center gap-0.5 sm:items-start sm:gap-2">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-sm text-[var(--turf-bright)] ring-1 ring-white/15 sm:h-12 sm:w-12 sm:text-lg">
                    {player.jersey_number}
                  </span>
                  <div className="min-w-0 flex-1">
                    {/* Mobile : nom + actions en un seul bloc compact */}
                    <div className="inline-flex max-w-full min-w-0 items-center">
                      <p className="min-w-0 truncate text-[0.95rem] font-semibold leading-tight text-white sm:text-base">
                        {playerDisplayName(player)}
                      </p>
                      <span className="inline-flex shrink-0 items-center pl-0.5">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="min-h-8 rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--mist)] sm:min-h-10 sm:rounded-xl sm:px-3 sm:py-2 sm:text-xs"
                          >
                            {saving ? "…" : autoSaved ? "Fermer ✓" : "Fermer"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(player)}
                            aria-label={`Modifier ${player.name}`}
                            className="inline-flex h-7 w-6 items-center justify-center text-[var(--turf-bright)] active:bg-white/10 sm:h-11 sm:w-11 sm:rounded-xl"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden>
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(player.id)}
                          aria-label={`Supprimer ${player.name}`}
                          className="-ml-1 inline-flex h-7 w-6 items-center justify-center text-red-300 active:bg-white/10 sm:ml-0 sm:h-11 sm:w-11 sm:rounded-xl"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden>
                            <path d="M3 6h18" />
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                          </svg>
                        </button>
                      </span>
                    </div>
                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1 sm:mt-1 sm:gap-1.5">
                      <p className="meta-secondary">
                        {POSITION_LABELS[player.position]}
                        {minutesByPlayer.has(player.id)
                          ? ` · ${formatMinutes(minutesByPlayer.get(player.id) ?? 0)}`
                          : ""}
                      </p>
                      {needsPlayIds.has(player.id) &&
                        !isPlayerUnavailable(player) && (
                          <span
                            className="thumb-badge shrink-0 border border-sky-300/55 bg-sky-500/25 text-sky-50"
                            title={`${formatMinutes(minutesByPlayer.get(player.id) ?? 0)} jouées — parmi les moins utilisées`}
                          >
                            À faire jouer
                          </span>
                        )}
                      <Link
                        href={`/joueurs/${player.id}`}
                        className="thumb-badge shrink-0 border border-[var(--turf-bright)]/55 bg-[var(--turf)]/15 text-[var(--turf-bright)]"
                      >
                        Fiche
                      </Link>
                    </div>
                  </div>
                </div>

                {isEditing && edit ? (
                  <div className="mt-3 grid gap-2.5">
                    <p className="text-xs text-[var(--mist)]">
                      {saving
                        ? "Enregistrement…"
                        : autoSaved
                          ? "Enregistré automatiquement"
                          : "Modifie puis attends — enregistrement auto"}
                    </p>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">Nom</span>
                      <input
                        value={edit.name}
                        onChange={(e) =>
                          setEdit((prev) =>
                            prev ? { ...prev, name: e.target.value } : prev,
                          )
                        }
                        className="rounded-lg border border-[var(--turf-bright)] bg-[var(--ink)] px-3 py-2 text-white outline-none"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">N°</span>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={edit.jersey_number}
                          onChange={(e) =>
                            setEdit((prev) =>
                              prev
                                ? { ...prev, jersey_number: e.target.value }
                                : prev,
                            )
                          }
                          className="rounded-lg border border-[var(--turf-bright)] bg-[var(--ink)] px-3 py-2 text-white outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">Pied</span>
                        <input
                          value={edit.footText}
                          onChange={(e) =>
                            setEdit((prev) =>
                              prev
                                ? { ...prev, footText: e.target.value }
                                : prev,
                            )
                          }
                          placeholder="Droit, Gauche…"
                          className="rounded-lg border border-[var(--turf-bright)] bg-[var(--ink)] px-3 py-2 text-white outline-none"
                        />
                      </label>
                    </div>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">État</span>
                      <input
                        value={edit.statusText}
                        onChange={(e) =>
                          setEdit((prev) =>
                            prev
                              ? { ...prev, statusText: e.target.value }
                              : prev,
                          )
                        }
                        placeholder="Disponible, Jaune, Blessé…"
                        className="rounded-lg border border-[var(--turf-bright)] bg-[var(--ink)] px-3 py-2 text-white outline-none"
                      />
                    </label>
                    {(parseStatus(edit.statusText) === "blesse" ||
                      parseStatus(edit.statusText) === "malade" ||
                      parseStatus(edit.statusText) === "suspendu" ||
                      parseStatus(edit.statusText) === "jaune") && (
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                          {parseStatus(edit.statusText) === "jaune"
                            ? "Nb jaunes"
                            : parseStatus(edit.statusText) === "suspendu"
                              ? "Matchs"
                              : "Jours"}
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={
                            parseStatus(edit.statusText) === "jaune"
                              ? edit.yellowCards
                              : edit.statusMatches
                          }
                          onChange={(e) =>
                            setEdit((prev) =>
                              prev
                                ? parseStatus(prev.statusText) === "jaune"
                                  ? { ...prev, yellowCards: e.target.value }
                                  : {
                                      ...prev,
                                      statusMatches: e.target.value,
                                    }
                                : prev,
                            )
                          }
                          className="rounded-lg border border-[var(--turf-bright)] bg-[var(--ink)] px-3 py-2 text-white outline-none"
                        />
                      </label>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5">
                    <div className="flex flex-wrap gap-3">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-xs text-[var(--mist)]">Buts</span>
                        <span className="min-w-[1.25rem] text-center font-[family-name:var(--font-display)] text-[var(--turf-bright)]">
                          {stats.goals}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-xs text-[var(--mist)]">Passes</span>
                        <span className="min-w-[1.25rem] text-center font-[family-name:var(--font-display)] text-sky-300">
                          {stats.assists}
                        </span>
                      </div>
                    </div>
                    <div className="text-sm">
                      {isPlayerInjured(player) ? (
                        <span className="text-orange-300">Blessé</span>
                      ) : isPlayerIll(player) ? (
                        <span className="text-violet-300">Malade</span>
                      ) : isPlayerSuspended(player) ? (
                        <span className="text-red-300">Suspendu</span>
                      ) : (player.yellow_cards ?? 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 text-yellow-300">
                          <CardIcon color="yellow" className="h-3 w-2" />
                          {player.yellow_cards}
                        </span>
                      ) : (
                        <span className="text-[var(--turf-bright)]">OK</span>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        </>
      )}
    </div>
  );
}
