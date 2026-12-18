"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { playerDisplayName } from "@/lib/player-profile";
import { supabase } from "@/lib/supabase/client";
import { toastSuccess } from "@/lib/toast";
import {
  buildStatRanking,
  countSimulatedMatches,
  type RankingFormat,
  type SheetLike,
  type StatKind,
  type StatRow,
} from "@/lib/scorers";
import { fetchTeamName } from "@/lib/team";
import {
  FORMAT_LABELS,
  POSITION_LABELS,
  type MatchFormat,
  type Player,
} from "@/lib/types";

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const STAT_LABELS: Record<
  StatKind,
  { title: string; top: string; unit: (n: number) => string; empty: string }
> = {
  goals: {
    title: "Buteurs",
    top: "Meilleur buteur",
    unit: (n) => `but${n > 1 ? "s" : ""}`,
    empty: "Aucun buteur pour l’instant",
  },
  assists: {
    title: "Passes décisives",
    top: "Meilleur passeur (cumul)",
    unit: (n) => `passe${n > 1 ? "s" : ""}`,
    empty: "Aucun passeur pour l’instant",
  },
};

const FORMAT_FILTERS: { value: RankingFormat; label: string }[] = [
  { value: "all", label: "Tous les matchs" },
  { value: "11", label: FORMAT_LABELS["11"] },
  { value: "5", label: FORMAT_LABELS["5"] },
];

function formatFilterLabel(format: RankingFormat) {
  if (format === "all") return "Cumul tous matchs";
  return FORMAT_LABELS[format as MatchFormat];
}

function StatsList({
  rows,
  teamName,
  format,
  kind,
  simulatedMatches,
  highlightPlayerId,
  onUpdateValue,
  savingPlayerId,
}: {
  rows: StatRow[];
  teamName: string;
  format: RankingFormat;
  kind: StatKind;
  simulatedMatches: number;
  highlightPlayerId?: string | null;
  onUpdateValue: (playerId: string, value: number) => Promise<void>;
  savingPlayerId?: string | null;
}) {
  const labels = STAT_LABELS[kind];
  const top = rows.find((r) => r.value > 0) ?? null;
  const totalValue = rows.reduce((sum, r) => sum + r.value, 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--line)] pb-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--mist)]">
            {labels.title} · {formatFilterLabel(format)} · {teamName}
          </p>
          {top ? (
            <p className="mt-1 font-[family-name:var(--font-display)] text-3xl tracking-wide text-white">
              {labels.top} : {top.name}
              <span className="ml-2 text-[var(--turf-bright)]">
                {top.value} {labels.unit(top.value)}
              </span>
            </p>
          ) : (
            <p className="mt-1 font-[family-name:var(--font-display)] text-3xl tracking-wide text-white">
              {labels.empty}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--mist)]">
            Tape le chiffre pour modifier le cumul — le classement se met à
            jour.
          </p>
        </div>
        <div className="text-right text-sm text-[var(--mist)]">
          <p>
            {rows.length} joueur{rows.length > 1 ? "s" : ""}
            {simulatedMatches > 0
              ? ` · ${simulatedMatches} match${simulatedMatches > 1 ? "s" : ""}`
              : " · aucun match simulé"}
          </p>
          <p className="mt-1 text-[var(--turf-bright)]">
            Cumul club : {totalValue} {labels.unit(totalValue)}
          </p>
        </div>
      </div>

      <ol className="space-y-2">
        {rows.map((row, index) => {
          const rank = index + 1;
          const isTop = Boolean(top && row.playerId === top.playerId);
          const isHighlight = highlightPlayerId === row.playerId;
          const isEditing = editingId === row.playerId;
          const isSaving = savingPlayerId === row.playerId;
          return (
            <li
              key={row.playerId}
              className={`surface-card flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4 ${
                isHighlight
                  ? "border-sky-400/50 bg-sky-500/15"
                  : isTop
                    ? "border-[var(--turf-bright)]/30 bg-[var(--turf)]/10"
                    : ""
              }`}
            >
              <span
                className={`w-8 shrink-0 text-center font-[family-name:var(--font-display)] text-xl ${
                  isTop ? "text-[var(--turf-bright)]" : "text-[var(--mist)]"
                }`}
              >
                {rank}
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/25 text-sm font-semibold text-white">
                {row.jerseyNumber || "—"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-white">{row.name}</p>
                <p className="text-xs text-[var(--mist)]">
                  {POSITION_LABELS[row.position]}
                  {row.matches > 0
                    ? ` · ${row.matches} match${row.matches > 1 ? "s" : ""}`
                    : " · 0 match"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isEditing ? (
                  <>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      inputMode="numeric"
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setEditingId(null);
                          setDraft("");
                        }
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const next = Math.max(
                            0,
                            Math.min(999, Math.round(Number(draft) || 0)),
                          );
                          void onUpdateValue(row.playerId, next).then(() => {
                            setEditingId(null);
                            setDraft("");
                          });
                        }
                      }}
                      className="field !min-h-10 w-16 !px-2 text-center font-[family-name:var(--font-display)] text-xl"
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        const next = Math.max(
                          0,
                          Math.min(999, Math.round(Number(draft) || 0)),
                        );
                        void onUpdateValue(row.playerId, next).then(() => {
                          setEditingId(null);
                          setDraft("");
                        });
                      }}
                      className="tap-scale min-h-10 rounded-lg bg-[var(--turf-bright)] px-2.5 text-xs font-bold text-[var(--ink)] disabled:opacity-40"
                    >
                      {isSaving ? "…" : "OK"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(row.playerId);
                      setDraft(String(row.value));
                    }}
                    className="tap-scale text-right"
                    title="Modifier le cumul"
                  >
                    <p
                      className={`font-[family-name:var(--font-display)] text-2xl tracking-wide ${
                        row.value > 0
                          ? "text-[var(--turf-bright)]"
                          : "text-[var(--mist)]"
                      }`}
                    >
                      {row.value}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                      {labels.unit(row.value)} · modifier
                    </p>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ScorersRanking() {
  const searchParams = useSearchParams();
  const initialKind =
    searchParams.get("stat") === "assists" ? "assists" : "goals";
  const [players, setPlayers] = useState<Player[]>([]);
  const [sheets, setSheets] = useState<SheetLike[]>([]);
  const [selections, setSelections] = useState<
    { match_sheet_id: string; player_id: string }[]
  >([]);
  const [teamName, setTeamName] = useState("Mon équipe");
  const [format, setFormat] = useState<RankingFormat>("all");
  const [kind, setKind] = useState<StatKind>(initialKind);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [goalsInput, setGoalsInput] = useState("0");
  const [assistsInput, setAssistsInput] = useState("0");
  const [highlightPlayerId, setHighlightPlayerId] = useState<string | null>(
    null,
  );
  const [savingPlayerId, setSavingPlayerId] = useState<string | null>(null);

  useEffect(() => {
    const next =
      searchParams.get("stat") === "assists" ? "assists" : "goals";
    setKind(next);
  }, [searchParams]);

  const load = useCallback(async (options?: { silent?: boolean }) => {
    setError(null);
    if (!options?.silent) setLoading(true);

    const [playersRes, sheetsRes, clubName] = await Promise.all([
      supabase.from("players").select("*").order("jersey_number"),
      supabase
        .from("match_sheets")
        .select("id, match_format, simulation_events, simulated_at")
        .not("simulated_at", "is", null),
      fetchTeamName(),
    ]);
    setTeamName(clubName);

    if (playersRes.error) {
      setError(playersRes.error.message);
      if (!options?.silent) setLoading(false);
      return;
    }
    if (sheetsRes.error) {
      setError(sheetsRes.error.message);
      if (!options?.silent) setLoading(false);
      return;
    }

    const loadedSheets = (sheetsRes.data ?? []) as SheetLike[];
    setPlayers((playersRes.data as Player[]) ?? []);
    setSheets(loadedSheets);

    if (loadedSheets.length > 0) {
      const selRes = await supabase
        .from("match_sheet_players")
        .select("match_sheet_id, player_id")
        .in(
          "match_sheet_id",
          loadedSheets.map((s) => s.id),
        );
      if (selRes.error) {
        setError(selRes.error.message);
        setSelections([]);
      } else {
        setSelections(selRes.data ?? []);
      }
    } else {
      setSelections([]);
    }

    if (!options?.silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const searchHits = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (q.length < 1) return [];
    return players
      .filter((p) => {
        const name = normalizeSearch(playerDisplayName(p));
        const first = normalizeSearch(p.first_name ?? "");
        const jersey = String(p.jersey_number ?? "");
        return (
          name.includes(q) ||
          first.startsWith(q) ||
          first.includes(q) ||
          jersey === q
        );
      })
      .slice(0, 8);
  }, [players, searchQuery]);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === selectedPlayerId) ?? null,
    [players, selectedPlayerId],
  );

  function pickPlayer(player: Player) {
    setSelectedPlayerId(player.id);
    setSearchQuery(playerDisplayName(player));
    setGoalsInput(String(player.goals ?? 0));
    setAssistsInput(String(player.assists ?? 0));
    setError(null);
  }

  function resetStatsForm() {
    setSearchQuery("");
    setSelectedPlayerId(null);
    setGoalsInput("0");
    setAssistsInput("0");
  }

  async function applyPlayerStats(
    playerId: string,
    next: { goals?: number; assists?: number },
  ): Promise<boolean> {
    const current = players.find((p) => p.id === playerId);
    if (!current) return false;

    const goals =
      next.goals !== undefined
        ? Math.max(0, Math.min(999, Math.round(next.goals)))
        : (current.goals ?? 0);
    const assists =
      next.assists !== undefined
        ? Math.max(0, Math.min(999, Math.round(next.assists)))
        : (current.assists ?? 0);

    setSavingPlayerId(playerId);
    setError(null);

    const { error: err } = await supabase
      .from("players")
      .update({
        goals,
        assists,
        updated_at: new Date().toISOString(),
      })
      .eq("id", playerId);

    if (err) {
      setError(err.message);
      setSavingPlayerId(null);
      return false;
    }

    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, goals, assists } : p)),
    );
    setHighlightPlayerId(playerId);
    toastSuccess(
      `${playerDisplayName(current)} : ${goals} but${goals !== 1 ? "s" : ""} · ${assists} passe${assists !== 1 ? "s" : ""} — classement mis à jour.`,
    );
    await load({ silent: true });
    setSavingPlayerId(null);
    window.setTimeout(() => setHighlightPlayerId(null), 4000);
    return true;
  }

  async function handleSaveStats(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    if (!selectedPlayer) {
      setError("Choisis un joueur de l’effectif dans la recherche.");
      setSaving(false);
      return;
    }

    const goals = Math.max(
      0,
      Math.min(999, Math.round(Number(goalsInput) || 0)),
    );
    const assists = Math.max(
      0,
      Math.min(999, Math.round(Number(assistsInput) || 0)),
    );

    const ok = await applyPlayerStats(selectedPlayer.id, { goals, assists });
    if (ok) {
      if (goals > 0) setKind("goals");
      else if (assists > 0) setKind("assists");
      resetStatsForm();
      setShowAdd(false);
    }
    setSaving(false);
  }

  async function handleInlineUpdate(playerId: string, value: number) {
    if (kind === "goals") {
      await applyPlayerStats(playerId, { goals: value });
      setKind("goals");
    } else {
      await applyPlayerStats(playerId, { assists: value });
      setKind("assists");
    }
  }

  const rows = useMemo(
    () => buildStatRanking(players, sheets, selections, format, kind),
    [players, sheets, selections, format, kind],
  );
  const simulatedMatches = useMemo(
    () => countSimulatedMatches(sheets, format),
    [sheets, format],
  );

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement du classement…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-[var(--line)] bg-[var(--ink-elevated)]/80 p-1">
          {(["goals", "assists"] as StatKind[]).map((value) => {
            const active = kind === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setKind(value)}
                className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition ${
                  active
                    ? "bg-[var(--turf)] text-white shadow-[0_6px_18px_var(--turf-glow)]"
                    : "text-[var(--mist)] hover:text-white"
                }`}
              >
                {STAT_LABELS[value].title}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            setShowAdd((v) => !v);
            setError(null);
                    if (showAdd) resetStatsForm();
          }}
          className="tap-scale min-h-11 rounded-xl bg-[var(--turf-bright)] px-4 text-sm font-bold text-[var(--ink)]"
        >
          {showAdd ? "Fermer" : "Saisir buts / passes"}
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={(e) => void handleSaveStats(e)}
          className="panel space-y-3"
        >
          <p className="text-xs text-[var(--mist)]">
            Cherche un joueur déjà dans l’effectif, le n° et le poste se
            remplissent tout seuls — tu ne saisis que les buts / passes.
          </p>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Rechercher (prénom / nom / n°)
            </span>
            <input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedPlayerId(null);
              }}
              className="field"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Ex. bastien"
            />
          </label>

          {!selectedPlayer && searchQuery.trim() && searchHits.length > 0 && (
            <ul className="overflow-hidden rounded-xl border border-[var(--line)]">
              {searchHits.map((player) => (
                <li key={player.id}>
                  <button
                    type="button"
                    onClick={() => pickPlayer(player)}
                    className="tap-scale flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left active:bg-white/5"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-sm text-[var(--turf-bright)]">
                      {player.jersey_number}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-white">
                        {playerDisplayName(player)}
                      </span>
                      <span className="text-xs text-[var(--mist)]">
                        {POSITION_LABELS[player.position]} ·{" "}
                        {player.goals ?? 0} but
                        {(player.goals ?? 0) !== 1 ? "s" : ""} ·{" "}
                        {player.assists ?? 0} passe
                        {(player.assists ?? 0) !== 1 ? "s" : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!selectedPlayer && searchQuery.trim() && searchHits.length === 0 && (
            <p className="text-sm text-amber-100">
              Aucun joueur trouvé dans l’effectif pour « {searchQuery.trim()} ».
            </p>
          )}

          {selectedPlayer && (
            <div className="grid gap-3 rounded-xl border border-[var(--turf-bright)]/30 bg-[var(--turf)]/10 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                  Joueur
                </p>
                <p className="font-semibold text-white">
                  {playerDisplayName(selectedPlayer)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                  N° maillot
                </p>
                <p className="font-mono text-lg text-[var(--turf-bright)]">
                  {selectedPlayer.jersey_number}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                  Poste
                </p>
                <p className="text-white">
                  {POSITION_LABELS[selectedPlayer.position]}
                </p>
              </div>
              <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                  Nombre de buts
                </span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  inputMode="numeric"
                  value={goalsInput}
                  onChange={(e) => setGoalsInput(e.target.value)}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--mist)]">
                  Passes décisives
                </span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  inputMode="numeric"
                  value={assistsInput}
                  onChange={(e) => setAssistsInput(e.target.value)}
                  className="field"
                />
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || !selectedPlayer}
            className="btn-primary disabled:opacity-40"
          >
            {saving ? "Enregistrement…" : "Enregistrer le cumul"}
          </button>
        </form>
      )}

      {error && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {players.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-10 text-center text-[var(--mist)]">
          Aucun joueur dans l’effectif. Ajoute-les d’abord dans{" "}
          <span className="text-white">Effectif</span>, puis saisis ici leurs
          buts / passes.
        </p>
      ) : (
        <>
          <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-[var(--line)] bg-[var(--ink-elevated)]/80 p-1">
            {FORMAT_FILTERS.map(({ value, label }) => {
              const active = format === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFormat(value)}
                  className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition ${
                    active
                      ? "bg-[var(--turf)] text-white shadow-[0_6px_18px_var(--turf-glow)]"
                      : "text-[var(--mist)] hover:text-white"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <StatsList
            rows={rows}
            teamName={teamName}
            format={format}
            kind={kind}
            simulatedMatches={simulatedMatches}
            highlightPlayerId={highlightPlayerId}
            onUpdateValue={handleInlineUpdate}
            savingPlayerId={savingPlayerId}
          />
        </>
      )}
    </div>
  );
}
