"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_OPPONENT_KIT_COLOR } from "@/lib/kit-colors";
import { supabase } from "@/lib/supabase/client";
import {
  hideLeagueTeam,
  readHiddenLeagueTeams,
  unhideLeagueTeam,
} from "@/lib/league-hidden";
import {
  buildStandings,
  computeTitleRace,
  countStandingMatches,
  DEFAULT_REMAINING_MATCHES,
  normalizeTeamKey,
  POINTS_PER_WIN,
  statsFromResults,
  type LeagueTeamSeed,
  type MatchForStandings,
  type StandingRow,
  type StandingsFormat,
  type TitleRaceResult,
} from "@/lib/standings";
import { fetchTeamProfile } from "@/lib/team";
import { FORMAT_LABELS, type MatchFormat } from "@/lib/types";

const FORMAT_FILTERS: { value: StandingsFormat; label: string }[] = [
  { value: "all", label: "Tous les matchs" },
  { value: "11", label: FORMAT_LABELS["11"] },
  { value: "5", label: FORMAT_LABELS["5"] },
];

type StatsDraft = {
  name: string;
  won: string;
  drawn: string;
  lost: string;
  goalsFor: string;
  goalsAgainst: string;
  points: string;
};

function draftFromRow(row: StandingRow): StatsDraft {
  return {
    name: row.name,
    won: String(row.won),
    drawn: String(row.drawn),
    lost: String(row.lost),
    goalsFor: String(row.goalsFor),
    goalsAgainst: String(row.goalsAgainst),
    points: String(row.points),
  };
}

function parseStat(value: string) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(999, Math.floor(n)));
}

function formatFilterLabel(format: StandingsFormat) {
  if (format === "all") return "Tous formats";
  return FORMAT_LABELS[format as MatchFormat];
}

function StatInput({
  value,
  onChange,
  ariaLabel,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <input
      type="number"
      min={0}
      max={999}
      inputMode="numeric"
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={`w-12 rounded border border-[var(--line)] bg-[var(--ink)] px-1 py-1 text-center text-sm text-white outline-none focus:border-[var(--turf-bright)] ${className}`}
    />
  );
}

function MobileStatField({
  label,
  value,
  onChange,
  ariaLabel,
  readOnly,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  ariaLabel: string;
  readOnly?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
        {label}
      </span>
      {readOnly ? (
        <div className="min-h-11 rounded-xl border border-[var(--line)] bg-black/20 px-2 py-2.5 text-center text-sm font-semibold text-[var(--turf-bright)]">
          {value}
        </div>
      ) : (
        <input
          type="number"
          min={0}
          max={999}
          inputMode="numeric"
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => onChange?.(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--ink)] px-2 py-2.5 text-center text-sm text-white outline-none focus:border-[var(--turf-bright)]"
        />
      )}
    </label>
  );
}

export function TeamStandings() {
  const [matches, setMatches] = useState<MatchForStandings[]>([]);
  const [leagueTeams, setLeagueTeams] = useState<LeagueTeamSeed[]>([]);
  const [teamName, setTeamName] = useState("Mon équipe");
  const [kitColor, setKitColor] = useState<string | null>(null);
  const [format, setFormat] = useState<StandingsFormat>("all");
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamStats, setNewTeamStats] = useState<StatsDraft>({
    name: "",
    won: "0",
    drawn: "0",
    lost: "0",
    goalsFor: "0",
    goalsAgainst: "0",
    points: "0",
  });
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<StatsDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [hiddenTeamKeys, setHiddenTeamKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remainingMatches, setRemainingMatches] = useState(
    String(DEFAULT_REMAINING_MATCHES),
  );
  const [titleRace, setTitleRace] = useState<TitleRaceResult | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showRace, setShowRace] = useState(false);
  const [showAddStats, setShowAddStats] = useState(false);

  useEffect(() => {
    setHiddenTeamKeys(readHiddenLeagueTeams());
  }, []);

  function hideTeam(name: string) {
    setHiddenTeamKeys(hideLeagueTeam(name));
  }

  function unhideTeam(name: string) {
    setHiddenTeamKeys(unhideLeagueTeam(name));
  }

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false;
    setError(null);
    if (!silent) setLoading(true);

    const [sheetsRes, leagueRes, profile] = await Promise.all([
      supabase
        .from("match_sheets")
        .select(
          "opponent, home_score, away_score, match_format, kit_color, opponent_kit_color, simulated_at",
        )
        .not("home_score", "is", null)
        .not("away_score", "is", null),
      supabase
        .from("league_teams")
        .select(
          "id, name, kit_color, won, drawn, lost, goals_for, goals_against, points",
        )
        .order("name", { ascending: true }),
      fetchTeamProfile(),
    ]);

    setTeamName(profile.name);
    setKitColor(profile.kitColor);

    if (sheetsRes.error) {
      setError(sheetsRes.error.message);
      setMatches([]);
    } else {
      setMatches((sheetsRes.data as MatchForStandings[]) ?? []);
    }

    if (leagueRes.error) {
      setError(leagueRes.error.message);
      setLeagueTeams([]);
    } else {
      type DbTeam = {
        id: string;
        name: string;
        kit_color: string | null;
        won: number;
        drawn: number;
        lost: number;
        goals_for: number;
        goals_against: number;
        points: number;
      };
      setLeagueTeams(
        ((leagueRes.data as DbTeam[]) ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          kitColor: t.kit_color,
          won: t.won ?? 0,
          drawn: t.drawn ?? 0,
          lost: t.lost ?? 0,
          goalsFor: t.goals_for ?? 0,
          goalsAgainst: t.goals_against ?? 0,
          points: t.points ?? 0,
        })),
      );
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load();

    function onTeamUpdate(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setTeamName(detail);
    }

    window.addEventListener("team-name-updated", onTeamUpdate);
    return () => window.removeEventListener("team-name-updated", onTeamUpdate);
  }, [load]);

  const rows = useMemo(
    () =>
      buildStandings(
        matches,
        teamName,
        kitColor,
        format,
        leagueTeams,
        hiddenTeamKeys,
      ),
    [matches, teamName, kitColor, format, leagueTeams, hiddenTeamKeys],
  );
  const matchesPlayed = useMemo(
    () => countStandingMatches(matches, format, hiddenTeamKeys),
    [matches, format, hiddenTeamKeys],
  );

  function applyPointsFromResults(draft: StatsDraft): StatsDraft {
    const computed = statsFromResults(
      parseStat(draft.won),
      parseStat(draft.drawn),
      parseStat(draft.lost),
    );
    return {
      ...draft,
      points: String(computed.points),
    };
  }

  function updateNewTeamStats(
    field: "won" | "drawn" | "lost" | "goalsFor" | "goalsAgainst",
    value: string,
  ) {
    setNewTeamStats((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "won" || field === "drawn" || field === "lost") {
        return applyPointsFromResults(next);
      }
      return next;
    });
  }

  async function handleAddTeam(e: React.FormEvent) {
    e.preventDefault();
    const name = newTeamName.trim();
    if (!name) return;

    if (name.toLowerCase() === teamName.trim().toLowerCase()) {
      setError("C’est déjà ton équipe.");
      return;
    }

    setAdding(true);
    setError(null);
    unhideTeam(name);

    const won = parseStat(newTeamStats.won);
    const drawn = parseStat(newTeamStats.drawn);
    const lost = parseStat(newTeamStats.lost);
    const goalsFor = parseStat(newTeamStats.goalsFor);
    const goalsAgainst = parseStat(newTeamStats.goalsAgainst);
    const points = parseStat(newTeamStats.points);

    const { error: err } = await supabase.from("league_teams").insert({
      name,
      kit_color: DEFAULT_OPPONENT_KIT_COLOR,
      won,
      drawn,
      lost,
      goals_for: goalsFor,
      goals_against: goalsAgainst,
      points,
    });

    if (err) {
      if (/unique|duplicate/i.test(err.message)) {
        setError("Cette équipe est déjà dans la ligue.");
      } else {
        setError(err.message);
      }
      setAdding(false);
      return;
    }

    setNewTeamName("");
    setNewTeamStats({
      name: "",
      won: "0",
      drawn: "0",
      lost: "0",
      goalsFor: "0",
      goalsAgainst: "0",
      points: "0",
    });
    setShowAddStats(false);
    setShowAdd(false);
    await load({ silent: true });
    setAdding(false);
  }

  async function ensureEditable(row: StandingRow): Promise<string | null> {
    if (row.leagueTeamId) return row.leagueTeamId;

    unhideTeam(row.name);

    const seed: Omit<LeagueTeamSeed, "id"> = {
      name: row.isUserTeam ? teamName.trim() || row.name : row.name,
      kitColor:
        row.kitColor ??
        (row.isUserTeam ? kitColor : DEFAULT_OPPONENT_KIT_COLOR),
      won: row.won,
      drawn: row.drawn,
      lost: row.lost,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      points: row.points,
    };

    const { data, error: err } = await supabase
      .from("league_teams")
      .insert({
        name: seed.name,
        kit_color: seed.kitColor,
        won: seed.won,
        drawn: seed.drawn,
        lost: seed.lost,
        goals_for: seed.goalsFor,
        goals_against: seed.goalsAgainst,
        points: seed.points,
      })
      .select("id")
      .single();

    if (err) {
      if (/unique|duplicate/i.test(err.message)) {
        const { data: existing } = await supabase
          .from("league_teams")
          .select(
            "id, name, kit_color, won, drawn, lost, goals_for, goals_against, points",
          )
          .ilike("name", row.name.trim())
          .maybeSingle();
        if (!existing) return null;
        const found = existing as {
          id: string;
          name: string;
          kit_color: string | null;
          won: number;
          drawn: number;
          lost: number;
          goals_for: number;
          goals_against: number;
          points: number;
        };
        setLeagueTeams((prev) =>
          prev.some((t) => t.id === found.id)
            ? prev
            : [
                ...prev,
                {
                  id: found.id,
                  name: found.name,
                  kitColor: found.kit_color,
                  won: found.won ?? 0,
                  drawn: found.drawn ?? 0,
                  lost: found.lost ?? 0,
                  goalsFor: found.goals_for ?? 0,
                  goalsAgainst: found.goals_against ?? 0,
                  points: found.points ?? 0,
                },
              ],
        );
        return found.id;
      }
      setError(err.message);
      return null;
    }

    const id = (data as { id: string }).id;
    setLeagueTeams((prev) =>
      prev.some((t) => t.id === id) ? prev : [...prev, { id, ...seed }],
    );
    return id;
  }

  async function startEdit(row: StandingRow) {
    setError(null);
    const id = await ensureEditable(row);
    if (!id) return;
    setEditingId(id);
    setDraft(draftFromRow({ ...row, leagueTeamId: id }));
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(null);
  }

  async function saveEdit(
    leagueTeamId: string,
    previousName: string,
    isUserTeam: boolean,
  ) {
    if (!draft) return;
    setSavingEdit(true);
    setError(null);

    const name = draft.name.trim();
    if (!name) {
      setError("Le nom de l’équipe est requis.");
      setSavingEdit(false);
      return;
    }

    if (
      !isUserTeam &&
      normalizeTeamKey(name) === normalizeTeamKey(teamName)
    ) {
      setError("Ce nom est déjà celui de ton équipe.");
      setSavingEdit(false);
      return;
    }

    const won = parseStat(draft.won);
    const drawn = parseStat(draft.drawn);
    const lost = parseStat(draft.lost);
    const goalsFor = parseStat(draft.goalsFor);
    const goalsAgainst = parseStat(draft.goalsAgainst);
    const points = parseStat(draft.points);

    const { error: err } = await supabase
      .from("league_teams")
      .update({
        name,
        won,
        drawn,
        lost,
        goals_for: goalsFor,
        goals_against: goalsAgainst,
        points,
        updated_at: new Date().toISOString(),
      })
      .eq("id", leagueTeamId);

    if (err) {
      if (/unique|duplicate/i.test(err.message)) {
        setError("Une équipe porte déjà ce nom.");
      } else {
        setError(err.message);
      }
      setSavingEdit(false);
      return;
    }

    if (normalizeTeamKey(previousName) !== normalizeTeamKey(name)) {
      if (isUserTeam) {
        const { error: profileErr } = await supabase
          .from("team_profile")
          .update({
            name,
            updated_at: new Date().toISOString(),
          })
          .eq("id", true);
        if (profileErr) {
          setError(profileErr.message);
          setSavingEdit(false);
          return;
        }
        setTeamName(name);
        window.dispatchEvent(
          new CustomEvent("team-name-updated", { detail: name }),
        );
      } else {
        await supabase
          .from("match_sheets")
          .update({
            opponent: name,
            updated_at: new Date().toISOString(),
          })
          .ilike("opponent", previousName.trim());

        setMatches((prev) =>
          prev.map((m) =>
            normalizeTeamKey(m.opponent ?? "") ===
            normalizeTeamKey(previousName)
              ? { ...m, opponent: name }
              : m,
          ),
        );
      }
    }

    setEditingId(null);
    setDraft(null);
    setLeagueTeams((prev) =>
      prev.map((t) =>
        t.id === leagueTeamId
          ? { ...t, name, won, drawn, lost, goalsFor, goalsAgainst, points }
          : t,
      ),
    );
    setSavingEdit(false);
  }

  async function handleRemoveTeam(row: StandingRow) {
    if (row.isUserTeam) return;

    const teamKey = normalizeTeamKey(row.name);
    const id =
      row.leagueTeamId ??
      leagueTeams.find((t) => normalizeTeamKey(t.name) === teamKey)?.id ??
      null;

    setRemovingKey(teamKey);
    setError(null);

    if (id) {
      const { error: err } = await supabase
        .from("league_teams")
        .delete()
        .eq("id", id);
      if (err) {
        setError(err.message);
        setRemovingKey(null);
        return;
      }
      if (editingId === id) cancelEdit();
      setLeagueTeams((prev) => prev.filter((t) => t.id !== id));
    } else if (editingId && normalizeTeamKey(row.name) === teamKey) {
      cancelEdit();
    }

    hideTeam(row.name);
    setRemovingKey(null);
  }

  function updateDraft(
    field: "won" | "drawn" | "lost" | "goalsFor" | "goalsAgainst",
    value: string,
  ) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [field]: value };
      if (field === "won" || field === "drawn" || field === "lost") {
        return applyPointsFromResults(next);
      }
      return next;
    });
  }

  function handleTitleRace() {
    const n = Math.max(
      0,
      Math.min(99, Math.floor(Number(remainingMatches)) || 0),
    );
    setRemainingMatches(String(n));
    setTitleRace(computeTitleRace(rows, n));
  }

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement du classement…</p>;
  }

  const leader = rows[0] ?? null;

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {/* Actions rapides */}
      <div className="grid grid-cols-2 gap-2 md:max-w-md">
        <button
          type="button"
          onClick={() => {
            setShowAdd((v) => !v);
            if (!showAdd) setShowRace(false);
          }}
          className={`tap-scale min-h-12 rounded-xl border px-3 text-sm font-semibold transition ${
            showAdd
              ? "border-[var(--turf-bright)]/50 bg-[var(--turf)]/20 text-[var(--turf-bright)]"
              : "border-[var(--line)] bg-[var(--panel)] text-white"
          }`}
        >
          {showAdd ? "Fermer" : "+ Équipe"}
        </button>
        <button
          type="button"
          onClick={() => {
            setShowRace((v) => !v);
            if (!showRace) setShowAdd(false);
          }}
          className={`tap-scale min-h-12 rounded-xl border px-3 text-sm font-semibold transition ${
            showRace
              ? "border-[var(--turf-bright)]/50 bg-[var(--turf)]/20 text-[var(--turf-bright)]"
              : "border-[var(--line)] bg-[var(--panel)] text-white"
          }`}
        >
          Titre
        </button>
      </div>

      {showAdd ? (
        <form onSubmit={handleAddTeam} className="panel space-y-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Nom de l&apos;équipe
            </span>
            <input
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="Ex. PSG, OM…"
              autoComplete="off"
              className="min-h-12 rounded-xl border border-[var(--line)] bg-[var(--ink)] px-3.5 py-2.5 text-white outline-none focus:border-[var(--turf-bright)]"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowAddStats((v) => !v)}
            className="text-left text-xs font-semibold text-[var(--turf-bright)]"
          >
            {showAddStats ? "Masquer les stats" : "Stats optionnelles"}
          </button>
          {showAddStats ? (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["won", "V", true],
                  ["drawn", "N", true],
                  ["lost", "D", true],
                  ["goalsFor", "BP", true],
                  ["goalsAgainst", "BC", true],
                  ["points", "Pts", false],
                ] as const
              ).map(([field, label, editable]) => (
                <label key={field} className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                    {label}
                  </span>
                  {editable ? (
                    <input
                      type="number"
                      min={0}
                      max={999}
                      inputMode="numeric"
                      value={newTeamStats[field]}
                      onChange={(e) =>
                        updateNewTeamStats(field, e.target.value)
                      }
                      className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--ink)] px-2 py-2 text-center text-sm text-white outline-none focus:border-[var(--turf-bright)]"
                    />
                  ) : (
                    <div className="flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] bg-black/20 px-2 text-sm font-semibold text-[var(--turf-bright)]">
                      {newTeamStats[field]}
                    </div>
                  )}
                </label>
              ))}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={adding || !newTeamName.trim()}
            className="tap-scale min-h-12 w-full rounded-xl bg-[var(--turf-bright)] px-4 text-sm font-bold text-[var(--ink)] disabled:opacity-40"
          >
            {adding ? "Ajout…" : "Ajouter à la ligue"}
          </button>
        </form>
      ) : null}

      {showRace ? (
        <div className="panel space-y-3">
          <p className="text-sm text-[var(--mist)]">
            Matchs restants <span className="text-white/80">au total</span> ·{" "}
            {POINTS_PER_WIN} pts / victoire
          </p>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              max={99}
              inputMode="numeric"
              value={remainingMatches}
              onChange={(e) => {
                setRemainingMatches(e.target.value);
                setTitleRace(null);
              }}
              aria-label="Matchs restants"
              className="min-h-12 w-24 rounded-xl border border-[var(--line)] bg-[var(--ink)] px-3 text-center text-white outline-none focus:border-[var(--turf-bright)]"
            />
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleTitleRace}
              className="tap-scale btn-primary flex-1 disabled:opacity-40"
            >
              Calculer
            </button>
          </div>
          {titleRace ? (
            <div className="space-y-3 border-t border-[var(--line)] pt-3">
              {titleRace.titleClinchedBy ? (
                <p className="rounded-xl bg-[var(--turf)]/15 px-3 py-2.5 text-sm text-[var(--turf-bright)]">
                  Titre acquis :{" "}
                  <span className="font-semibold">
                    {titleRace.titleClinchedBy}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-[var(--mist)]">
                  {titleRace.remainingMatches} matchs · max{" "}
                  {titleRace.maxPointsLeftInSeason} pts encore en jeu
                </p>
              )}
              <ul className="space-y-1.5">
                {titleRace.contenders.map((team) => (
                  <li
                    key={team.teamKey}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${
                      team.isUserTeam ? "bg-[var(--turf)]/15" : "bg-black/20"
                    }`}
                  >
                    <span
                      className={`truncate text-sm font-semibold ${
                        team.isUserTeam
                          ? "text-[var(--turf-bright)]"
                          : "text-white"
                      }`}
                    >
                      {team.name}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--mist)]">
                      {team.points}→
                      <span className="font-semibold text-[var(--turf-bright)]">
                        {team.maxPoints}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {titleRace.eliminated.length > 0 ? (
                <p className="text-xs text-[var(--mist)]">
                  Éliminés :{" "}
                  {titleRace.eliminated.map((t) => t.name).join(", ")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Filtres collants */}
      <div
        role="tablist"
        aria-label="Filtrer par format"
        className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-20 grid grid-cols-3 gap-1 rounded-2xl border border-[var(--line)] bg-[var(--ink-elevated)] p-1 shadow-[var(--shadow-panel)]"
      >
        {FORMAT_FILTERS.map(({ value, label }) => {
          const active = format === value;
          const short =
            value === "all" ? "Tous" : value === "11" ? "À 11" : "À 5";
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFormat(value)}
              title={label}
              className={`min-h-11 rounded-xl px-2 text-sm font-semibold transition active:scale-[0.98] ${
                active
                  ? "bg-[var(--turf)] text-white shadow-[0_6px_18px_var(--turf-glow)]"
                  : "text-[var(--mist)]"
              }`}
            >
              {short}
            </button>
          );
        })}
      </div>

      {/* Leader résumé */}
      <div className="surface-card flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--mist)]">
            {formatFilterLabel(format)} · {rows.length} équipe
            {rows.length > 1 ? "s" : ""}
          </p>
          {leader && (matchesPlayed > 0 || rows.length > 1) ? (
            <p className="truncate font-[family-name:var(--font-display)] text-xl tracking-wide text-white">
              {leader.name}{" "}
              <span className="text-[var(--turf-bright)]">
                {leader.points} pts
              </span>
            </p>
          ) : (
            <p className="font-[family-name:var(--font-display)] text-lg text-white">
              Ajoute des équipes
            </p>
          )}
        </div>
        <p className="shrink-0 text-xs text-[var(--turf-bright)]">{teamName}</p>
      </div>

      {/* Classement */}
      <ul className="grid gap-2.5 md:grid-cols-2">
        {rows.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-[var(--line)] px-4 py-10 text-center text-sm text-[var(--mist)]">
            Aucune équipe pour l&apos;instant.
          </li>
        ) : (
          rows.map((row, index) => {
            const rank = index + 1;
            const isUser = row.isUserTeam;
            const isEditing =
              Boolean(editingId) && editingId === row.leagueTeamId && draft;
            const won = isEditing ? parseStat(draft.won) : row.won;
            const drawn = isEditing ? parseStat(draft.drawn) : row.drawn;
            const lost = isEditing ? parseStat(draft.lost) : row.lost;
            const goalsFor = isEditing
              ? parseStat(draft.goalsFor)
              : row.goalsFor;
            const goalsAgainst = isEditing
              ? parseStat(draft.goalsAgainst)
              : row.goalsAgainst;
            const points = isEditing ? parseStat(draft.points) : row.points;
            const played = won + drawn + lost;
            const goalDiff = goalsFor - goalsAgainst;
            const diffLabel =
              goalDiff > 0 ? `+${goalDiff}` : String(goalDiff);

            return (
              <li
                key={row.teamKey}
                className={`surface-card p-3.5 ${
                  isEditing
                    ? "border-[var(--turf-bright)]/35 bg-[var(--turf)]/15"
                    : isUser
                      ? "border-[var(--turf-bright)]/25 bg-[var(--turf)]/10"
                      : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-base ${
                      rank === 1
                        ? "text-[var(--turf-bright)]"
                        : "text-[var(--mist)]"
                    }`}
                  >
                    {rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                        style={{
                          backgroundColor: row.kitColor ?? "transparent",
                        }}
                        aria-hidden
                      />
                      <p
                        className={`truncate text-sm font-semibold ${
                          isUser ? "text-[var(--turf-bright)]" : "text-white"
                        }`}
                      >
                        {row.name}
                        {isUser ? " (toi)" : ""}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--mist)]">
                      {played} MJ · {won}-{drawn}-{lost} · Diff {diffLabel}
                    </p>
                  </div>
                  <p className="shrink-0 font-[family-name:var(--font-display)] text-2xl tracking-wide text-[var(--turf-bright)]">
                    {points}
                  </p>
                </div>

                {isEditing && draft ? (
                  <div className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                        Nom
                      </span>
                      <input
                        value={draft.name}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev ? { ...prev, name: e.target.value } : prev,
                          )
                        }
                        aria-label="Nom de l’équipe"
                        className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-white outline-none focus:border-[var(--turf-bright)]"
                      />
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <MobileStatField
                        label="V"
                        value={draft.won}
                        ariaLabel="Victoires"
                        onChange={(v) => updateDraft("won", v)}
                      />
                      <MobileStatField
                        label="N"
                        value={draft.drawn}
                        ariaLabel="Nuls"
                        onChange={(v) => updateDraft("drawn", v)}
                      />
                      <MobileStatField
                        label="D"
                        value={draft.lost}
                        ariaLabel="Défaites"
                        onChange={(v) => updateDraft("lost", v)}
                      />
                      <MobileStatField
                        label="BP"
                        value={draft.goalsFor}
                        ariaLabel="Buts pour"
                        onChange={(v) => updateDraft("goalsFor", v)}
                      />
                      <MobileStatField
                        label="BC"
                        value={draft.goalsAgainst}
                        ariaLabel="Buts contre"
                        onChange={(v) => updateDraft("goalsAgainst", v)}
                      />
                      <MobileStatField
                        label="Pts"
                        value={draft.points}
                        ariaLabel="Points"
                        readOnly
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() =>
                          void saveEdit(editingId!, row.name, isUser)
                        }
                        className="tap-scale min-h-12 rounded-xl bg-[var(--turf)] text-sm font-semibold text-white disabled:opacity-40"
                      >
                        {savingEdit ? "…" : "Enregistrer"}
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={cancelEdit}
                        className="min-h-12 rounded-xl border border-[var(--line)] text-sm text-[var(--mist)]"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void startEdit(row)}
                      className="tap-scale min-h-10 flex-1 rounded-xl border border-[var(--line)] text-xs font-semibold text-white active:bg-white/10"
                    >
                      Éditer
                    </button>
                    {!isUser ? (
                      <button
                        type="button"
                        disabled={removingKey === row.teamKey}
                        onClick={() => void handleRemoveTeam(row)}
                        className="min-h-10 rounded-xl border border-red-400/30 px-3 text-xs font-semibold text-red-300 active:bg-red-500/10 disabled:opacity-40"
                      >
                        Retirer
                      </button>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
