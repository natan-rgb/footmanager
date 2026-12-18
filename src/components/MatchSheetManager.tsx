"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { CardIcon } from "@/components/CardIcon";
import { InjuryIcon, SubIcon } from "@/components/EventIcons";
import { KitColorPicker } from "@/components/KitColorPicker";
import { MatchCallupsPanel } from "@/components/MatchCallupsPanel";
import { MatchSheetQrModal } from "@/components/MatchSheetQrModal";
import { OpponentMemoryPanel } from "@/components/OpponentMemoryPanel";
import {
  MatchResultEntry,
  buildManualResultEvents,
  type AwayGoalEntry,
  type ChronoGoalEntry,
  type GoalEntry,
  type GoalEntryMode,
} from "@/components/MatchResultEntry";
import { PitchGoals } from "@/components/PitchGoals";
import { SetPiecesPanel } from "@/components/SetPiecesPanel";
import { VestiaireMode } from "@/components/VestiaireMode";
import { VictoryBadge } from "@/components/VictoryBadge";
import { buildMatchResultSummaryText } from "@/lib/match-result-summary";
import {
  cacheOfflineMatch,
  cacheOfflinePlayers,
  getOfflineMatch,
  isLikelyOffline,
} from "@/lib/offline-cache";
import {
  emptyMatchSetPieces,
  formatSetPiecesShareLines,
  parseMatchSetPieces,
  pruneSetPiecesPlayers,
  type MatchSetPieces,
} from "@/lib/set-pieces";
import { toastError, toastInfo, toastSuccess } from "@/lib/toast";
import {
  getDefaultFormationId,
  getFormation,
  getFormationsForFormat,
  getMaxStarters,
  getMinStarters,
  getMaxSubstitutes,
} from "@/lib/formations";
import {
  DEFAULT_KIT_COLOR,
  DEFAULT_OPPONENT_KIT_COLOR,
  kitNumberColor,
} from "@/lib/kit-colors";
import {
  rememberInjuryReturn,
  restorePlayerToSlot,
} from "@/lib/injuries";
import {
  addCareerStats,
  syncCareerStatsOnResultEdit,
} from "@/lib/career-stats";
import { ensureLeagueTeamFromMatchOpponent } from "@/lib/league-teams";
import { sharePreferWhatsApp, shareResultMessage } from "@/lib/share";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import { fetchMatchCallups } from "@/lib/callups";
import {
  checklistProgress,
  parseMatchChecklist,
  type MatchChecklistItem,
} from "@/lib/match-checklist";
import {
  clampMatchDuration,
  defaultDurationForFormat,
  MATCH_DURATION_OPTIONS,
} from "@/lib/match-duration";
import {
  fetchTypicalLineup,
  removePlayersFromTypicalLineups,
  saveTypicalLineup,
} from "@/lib/typical-lineup";
import {
  FOOT_LABELS,
  FORMAT_LABELS,
  MATCH_FORMATS,
  POSITION_LABELS,
  VENUE_LABELS,
  MAX_INJURED_PLAYERS,
  isPlayerIll,
  isPlayerInjured,
  isPlayerSuspended,
  isPlayerUnavailable,
  type MatchFormat,
  type MatchSheet,
  type MatchSheetPlayer,
  type MatchVenue,
  type Player,
  type SimulationEvent,
} from "@/lib/types";

type SelectionTarget =
  | { kind: "starter"; slotIndex: number }
  | { kind: "substitute"; slotIndex: number }
  | null;

type PlayerNameMenu = {
  player: Player;
  target: NonNullable<SelectionTarget>;
};

/** Découpe « Prénom Nom » depuis le champ name unique du joueur. */
function splitPlayerDisplayName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function MatchSheetManager({ matchId }: { matchId: string }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [sheet, setSheet] = useState<MatchSheet | null>(null);
  const [teamName, setTeamName] = useState("Mon équipe");
  const [coachName, setCoachName] = useState("");
  const [selections, setSelections] = useState<MatchSheetPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lineupMessage, setLineupMessage] = useState<string | null>(null);
  const [hasTypicalLineup, setHasTypicalLineup] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<
    "infos" | "compo" | "convo" | "checklist" | "resultat"
  >("compo");
  const [picker, setPicker] = useState<SelectionTarget>(null);
  const [nameMenu, setNameMenu] = useState<PlayerNameMenu | null>(null);
  const [vestiaireOpen, setVestiaireOpen] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [checklist, setChecklist] = useState<MatchChecklistItem[]>([]);
  const [checklistDraft, setChecklistDraft] = useState("");
  const [setPieces, setSetPieces] = useState<MatchSetPieces>(emptyMatchSetPieces);
  const setPiecesRef = useRef(setPieces);
  setPiecesRef.current = setPieces;
  const memorySaveRef = useRef<(() => Promise<string | null>) | null>(null);
  const metaHydratedRef = useRef(false);
  const metaSaveGenRef = useRef(0);
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [victoryBadge, setVictoryBadge] = useState<{
    scoreLabel: string;
    opponent: string;
  } | null>(null);
  const [meta, setMeta] = useState({
    title: "",
    opponent: "",
    match_date: "",
    match_format: "11" as MatchFormat,
    match_duration_minutes: defaultDurationForFormat("11"),
    venue: "domicile" as MatchVenue,
    pitch_name: "",
    match_instructions: "",
    captain_player_id: "" as string,
    callup_info: "",
    kit_color: DEFAULT_KIT_COLOR,
    opponent_kit_color: DEFAULT_OPPONENT_KIT_COLOR,
  });

  const matchFormat = meta.match_format;
  const maxStarters = getMaxStarters(matchFormat);
  const minStarters = getMinStarters(matchFormat);
  const maxSubstitutes = getMaxSubstitutes(matchFormat);
  const availableFormations = getFormationsForFormat(matchFormat);
  const formation = getFormation(
    sheet?.formation ?? getDefaultFormationId(matchFormat),
    matchFormat,
  );
  const homeNumberColor = kitNumberColor(meta.kit_color);

  const startersBySlot = useMemo(() => {
    const map = new Map<number, MatchSheetPlayer>();
    for (const s of selections) {
      if (s.role === "starter") map.set(s.slot_index, s);
    }
    return map;
  }, [selections]);

  const substitutes = useMemo(
    () =>
      selections
        .filter((s) => s.role === "substitute")
        .sort((a, b) => a.slot_index - b.slot_index),
    [selections],
  );

  useEffect(() => {
    if (!meta.captain_player_id) return;
    if (!selections.some((s) => s.player_id === meta.captain_player_id)) {
      setMeta((m) => ({ ...m, captain_player_id: "" }));
    }
  }, [selections, meta.captain_player_id]);

  useEffect(() => {
    const valid = new Set(selections.map((s) => s.player_id));
    setSetPieces((prev) => {
      const next = pruneSetPiecesPlayers(prev, valid);
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
    });
  }, [selections]);

  const usedPlayerIds = useMemo(
    () => new Set(selections.map((s) => s.player_id)),
    [selections],
  );

  const availablePlayers = useMemo(
    () =>
      players.filter(
        (p) => !usedPlayerIds.has(p.id) && !isPlayerUnavailable(p),
      ),
    [players, usedPlayerIds],
  );

  /** Joueurs déjà sur la feuille (autre poste) — on peut les déplacer. */
  const placedPlayers = useMemo(
    () =>
      players.filter(
        (p) => usedPlayerIds.has(p.id) && !isPlayerUnavailable(p),
      ),
    [players, usedPlayerIds],
  );

  const placementLabelByPlayerId = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of selections) {
      if (!s.player_id) continue;
      if (s.role === "starter") {
        const label = formation.slots[s.slot_index]?.label;
        map.set(
          s.player_id,
          label ? `Titulaire · ${label}` : `Titulaire · poste ${s.slot_index + 1}`,
        );
      } else {
        map.set(s.player_id, `Remplaçant ${s.slot_index + 1}`);
      }
    }
    return map;
  }, [selections, formation.slots]);

  const injuredPlayers = useMemo(
    () => players.filter((p) => isPlayerInjured(p)),
    [players],
  );

  const illPlayers = useMemo(
    () => players.filter((p) => isPlayerIll(p)),
    [players],
  );

  const suspendedPlayers = useMemo(
    () => players.filter((p) => isPlayerSuspended(p)),
    [players],
  );

  const cautionedPlayers = useMemo(
    () =>
      players.filter(
        (p) =>
          !isPlayerSuspended(p) &&
          (p.yellow_cards ?? 0) > 0,
      ),
    [players],
  );

  const loadAll = useCallback(async () => {
    setError(null);
    setLineupMessage(null);
    setLoading(true);

    metaHydratedRef.current = false;

    const [{ data: playerData, error: playerErr }, profile] = await Promise.all(
      [
        supabase.from("players").select("*").order("jersey_number"),
        fetchTeamProfile(),
      ],
    );

    setTeamName(profile.name);
    setCoachName(profile.coachName);

    if (playerErr) {
      const offline = getOfflineMatch(matchId);
      if (offline && (isLikelyOffline() || offline.sheet.id === matchId)) {
        setOfflineMode(true);
        setPlayers(
          offline.selections
            .map((s) => s.player)
            .filter((p): p is Player => Boolean(p)),
        );
        setSheet(offline.sheet);
        setSelections(offline.selections);
        setChecklist(parseMatchChecklist(offline.sheet.match_checklist));
        setMeta({
          title: offline.sheet.title,
          opponent: offline.sheet.opponent ?? "",
          match_date: offline.sheet.match_date ?? "",
          match_format: offline.sheet.match_format ?? "11",
          match_duration_minutes: clampMatchDuration(
            offline.sheet.match_duration_minutes,
            offline.sheet.match_format ?? "11",
          ),
          venue: offline.sheet.venue ?? "domicile",
          pitch_name: offline.sheet.pitch_name ?? "",
          match_instructions: offline.sheet.match_instructions ?? "",
          captain_player_id: offline.sheet.captain_player_id ?? "",
          callup_info: offline.sheet.callup_info ?? "",
          kit_color: offline.sheet.kit_color || DEFAULT_KIT_COLOR,
          opponent_kit_color:
            offline.sheet.opponent_kit_color || DEFAULT_OPPONENT_KIT_COLOR,
        });
        setSetPieces(parseMatchSetPieces(offline.sheet.set_pieces));
        toastInfo("Mode hors ligne — dernière feuille en cache");
        setLoading(false);
        window.setTimeout(() => {
          metaHydratedRef.current = true;
        }, 0);
        return;
      }
      reportError(playerErr.message);
      setLoading(false);
      return;
    }
    setOfflineMode(false);
    setPlayers((playerData as Player[]) ?? []);

    const { data: current, error: sheetErr } = await supabase
      .from("match_sheets")
      .select("*")
      .eq("id", matchId)
      .single();

    if (sheetErr || !current) {
      const offline = getOfflineMatch(matchId);
      if (offline) {
        setOfflineMode(true);
        setSheet(offline.sheet);
        setSelections(offline.selections);
        setChecklist(parseMatchChecklist(offline.sheet.match_checklist));
        setMeta({
          title: offline.sheet.title,
          opponent: offline.sheet.opponent ?? "",
          match_date: offline.sheet.match_date ?? "",
          match_format: offline.sheet.match_format ?? "11",
          match_duration_minutes: clampMatchDuration(
            offline.sheet.match_duration_minutes,
            offline.sheet.match_format ?? "11",
          ),
          venue: offline.sheet.venue ?? "domicile",
          pitch_name: offline.sheet.pitch_name ?? "",
          match_instructions: offline.sheet.match_instructions ?? "",
          captain_player_id: offline.sheet.captain_player_id ?? "",
          callup_info: offline.sheet.callup_info ?? "",
          kit_color:
            offline.sheet.kit_color || profile.kitColor || DEFAULT_KIT_COLOR,
          opponent_kit_color:
            offline.sheet.opponent_kit_color || DEFAULT_OPPONENT_KIT_COLOR,
        });
        setSetPieces(parseMatchSetPieces(offline.sheet.set_pieces));
        toastInfo("Mode hors ligne — dernière feuille en cache");
        setLoading(false);
        window.setTimeout(() => {
          metaHydratedRef.current = true;
        }, 0);
        return;
      }
      reportError(sheetErr?.message ?? "Match introuvable.");
      setSheet(null);
      setLoading(false);
      return;
    }

    const match = current as MatchSheet;
    setSheet(match);
    const parsedChecklist = parseMatchChecklist(match.match_checklist);
    setChecklist(parsedChecklist);
    // Persiste la checklist par défaut si le match n’en avait pas encore
    if (
      !Array.isArray(match.match_checklist) ||
      match.match_checklist.length === 0
    ) {
      void supabase
        .from("match_sheets")
        .update({
          match_checklist: parsedChecklist,
          updated_at: new Date().toISOString(),
        })
        .eq("id", match.id);
    }
    setMeta({
      title: match.title,
      opponent: match.opponent ?? "",
      match_date: match.match_date ?? "",
      match_format: match.match_format ?? "11",
      match_duration_minutes: clampMatchDuration(
        match.match_duration_minutes,
        match.match_format ?? "11",
      ),
      venue: match.venue ?? "domicile",
      pitch_name: match.pitch_name ?? "",
      match_instructions: match.match_instructions ?? "",
      captain_player_id: match.captain_player_id ?? "",
      callup_info: match.callup_info ?? "",
      kit_color: match.kit_color || profile.kitColor || DEFAULT_KIT_COLOR,
      opponent_kit_color:
        match.opponent_kit_color || DEFAULT_OPPONENT_KIT_COLOR,
    });
    setSetPieces(parseMatchSetPieces(match.set_pieces));

    const { data: selData, error: selErr } = await supabase
      .from("match_sheet_players")
      .select("*, player:players(*)")
      .eq("match_sheet_id", match.id);

    let selsForCache: MatchSheetPlayer[] = [];
    if (selErr) {
      reportError(selErr.message);
      setSelections([]);
    } else {
      let sels = (selData as MatchSheetPlayer[]) ?? [];
      // Match pas encore joué : retirer les joueurs suspendus (carton rouge)
      if (!match.simulated_at) {
        const suspendedOnSheet = sels.filter(
          (s) => s.player && isPlayerSuspended(s.player),
        );
        if (suspendedOnSheet.length > 0) {
          await supabase
            .from("match_sheet_players")
            .delete()
            .in(
              "id",
              suspendedOnSheet.map((s) => s.id),
            );
          sels = sels.filter(
            (s) => !(s.player && isPlayerSuspended(s.player)),
          );
          const names = suspendedOnSheet
            .map((s) => s.player?.name)
            .filter(Boolean);
          setLineupMessage(
            names.length === 1
              ? `${names[0]} retiré de la feuille (carton rouge) — 1 joueur en moins.`
              : `${names.length} joueurs retirés de la feuille (carton rouge) — composition incomplète.`,
          );
        }
      }
      selsForCache = sels;
      setSelections(sels);
    }

    const format = match.match_format ?? "11";
    const roster = (playerData as Player[]) ?? [];
    const suspendedIds = roster
      .filter((p) => isPlayerSuspended(p))
      .map((p) => p.id);
    if (suspendedIds.length > 0) {
      const { removedCount } = await removePlayersFromTypicalLineups(
        suspendedIds,
      );
      if (removedCount > 0) {
        const names = roster
          .filter((p) => suspendedIds.includes(p.id))
          .map((p) => p.name);
        setLineupMessage((prev) => {
          const purgeMsg =
            names.length === 1
              ? `${names[0]} retiré de l’onze type (carton rouge) — 1 joueur en moins.`
              : `${names.length} joueurs retirés de l’onze type (carton rouge).`;
          return prev ? `${prev} ${purgeMsg}` : purgeMsg;
        });
      }
    }
    const typicalAfter = await fetchTypicalLineup(format);
    setHasTypicalLineup(
      Boolean(typicalAfter && typicalAfter.entries.length > 0),
    );

    cacheOfflinePlayers(profile.name, roster);
    cacheOfflineMatch(
      profile.name,
      { ...match, set_pieces: match.set_pieces ?? {} },
      selsForCache,
    );

    setLoading(false);
    window.setTimeout(() => {
      metaHydratedRef.current = true;
    }, 0);
  }, [matchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void fetchTypicalLineup(matchFormat).then((typical) => {
      setHasTypicalLineup(Boolean(typical && typical.entries.length > 0));
    });
  }, [matchFormat]);

  const tabStripRef = useRef<HTMLDivElement>(null);
  const tabStripReady = useRef(false);

  useEffect(() => {
    if (!tabStripReady.current) {
      tabStripReady.current = true;
      return;
    }
    const strip = tabStripRef.current;
    if (!strip) return;
    const active = strip.querySelector<HTMLElement>('[aria-selected="true"]');
    active?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [sheetTab]);

  const flashSaved = useCallback((label = "Enregistré") => {
    setSaveStatus("saved");
    toastSuccess(label);
    window.setTimeout(() => {
      setSaveStatus((s) => (s === "saved" ? "idle" : s));
    }, 1800);
  }, []);

  const reportError = useCallback((message: string) => {
    setError(message);
    toastError(message);
  }, []);

  const saveMeta = useCallback(
    async (options?: {
      includeMemory?: boolean;
      setPiecesOverride?: MatchSetPieces;
    }) => {
      if (!sheet) return false;
      const gen = ++metaSaveGenRef.current;
      const piecesToSave = options?.setPiecesOverride ?? setPiecesRef.current;
      if (options?.setPiecesOverride) {
        setPiecesRef.current = options.setPiecesOverride;
      }
      setSaveStatus("saving");
      setError(null);

      const { data, error: err } = await supabase
        .from("match_sheets")
        .update({
          title: meta.title.trim() || "Feuille de match",
          opponent: meta.opponent.trim() || null,
          match_date: meta.match_date || null,
          match_format: meta.match_format,
          match_duration_minutes: clampMatchDuration(
            meta.match_duration_minutes,
            meta.match_format,
          ),
          venue: meta.venue,
          pitch_name: meta.pitch_name.trim() || null,
          match_instructions: meta.match_instructions.trim(),
          captain_player_id: meta.captain_player_id || null,
          set_pieces: piecesToSave,
          kit_color: meta.kit_color,
          opponent_kit_color: meta.opponent_kit_color,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sheet.id)
        .select()
        .single();

      if (gen !== metaSaveGenRef.current) return false;

      if (err) {
        reportError(err.message);
        setSaveStatus("error");
        return false;
      }
      if (data) setSheet(data as MatchSheet);

      if (options?.includeMemory !== false && meta.opponent.trim() && memorySaveRef.current) {
        const memErr = await memorySaveRef.current();
        if (gen !== metaSaveGenRef.current) return false;
        if (memErr) {
          reportError(`Infos OK, mais mémoire adversaire : ${memErr}`);
          setSaveStatus("error");
          return false;
        }
      }

      flashSaved();
      return true;
    },
    [sheet, meta, flashSaved, reportError],
  );

  useEffect(() => {
    if (saveStatus !== "error") return;
    const t = window.setTimeout(() => setSaveStatus("idle"), 4000);
    return () => window.clearTimeout(t);
  }, [saveStatus]);

  async function persistChecklist(next: MatchChecklistItem[]) {
    if (!sheet) return;
    setChecklist(next);
    const { data, error: err } = await supabase
      .from("match_sheets")
      .update({
        match_checklist: next,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sheet.id)
      .select()
      .single();

    if (err) {
      reportError(err.message);
      return;
    }
    if (data) setSheet(data as MatchSheet);
  }

  async function toggleChecklistItem(item: MatchChecklistItem) {
    const next = checklist.map((row) =>
      row.id === item.id ? { ...row, done: !row.done } : row,
    );
    await persistChecklist(next);
  }

  async function addChecklistItem(e: FormEvent) {
    e.preventDefault();
    const label = checklistDraft.trim();
    if (!label || !sheet) return;
    const id = `custom-${Date.now()}`;
    const next = [...checklist, { id, label, done: false }];
    setChecklistDraft("");
    await persistChecklist(next);
  }

  async function removeChecklistItem(id: string) {
    await persistChecklist(checklist.filter((row) => row.id !== id));
  }

  async function changeFormation(formationId: string) {
    if (!sheet) return;
    setSaving(true);
    setError(null);

    const { data, error: err } = await supabase
      .from("match_sheets")
      .update({
        formation: formationId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sheet.id)
      .select()
      .single();

    if (err) reportError(err.message);
    else if (data) setSheet(data as MatchSheet);
    setSaving(false);
  }

  async function changeMatchFormat(format: MatchFormat) {
    if (!sheet || format === meta.match_format) return;
    setSaving(true);
    setError(null);

    const defaultFormation = getDefaultFormationId(format);
    const maxStart = getMaxStarters(format);
    const maxSubs = getMaxSubstitutes(format);

    const toRemove = selections.filter(
      (s) =>
        (s.role === "starter" && s.slot_index >= maxStart) ||
        (s.role === "substitute" && s.slot_index >= maxSubs),
    );

    if (toRemove.length > 0) {
      const { error: delErr } = await supabase
        .from("match_sheet_players")
        .delete()
        .in(
          "id",
          toRemove.map((s) => s.id),
        );
      if (delErr) {
        reportError(delErr.message);
        setSaving(false);
        return;
      }
    }

    const nextDuration = defaultDurationForFormat(format);
    const { data, error: err } = await supabase
      .from("match_sheets")
      .update({
        match_format: format,
        match_duration_minutes: nextDuration,
        formation: defaultFormation,
        opponent_formation: defaultFormation,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sheet.id)
      .select()
      .single();

    if (err) {
      reportError(err.message);
      setSaving(false);
      return;
    }

    setSheet(data as MatchSheet);
    setMeta((m) => ({
      ...m,
      match_format: format,
      match_duration_minutes: nextDuration,
    }));
    setSelections((prev) =>
      prev.filter(
        (s) =>
          !(
            (s.role === "starter" && s.slot_index >= maxStart) ||
            (s.role === "substitute" && s.slot_index >= maxSubs)
          ),
      ),
    );
    setSaving(false);
  }

  async function changeMatchDuration(minutes: number) {
    if (!sheet) return;
    const next = clampMatchDuration(minutes, meta.match_format);
    if (next === meta.match_duration_minutes) return;

    setSaving(true);
    setError(null);
    setMeta((m) => ({ ...m, match_duration_minutes: next }));

    const { data, error: err } = await supabase
      .from("match_sheets")
      .update({
        match_duration_minutes: next,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sheet.id)
      .select()
      .single();

    if (err) {
      reportError(err.message);
      setMeta((m) => ({
        ...m,
        match_duration_minutes: clampMatchDuration(
          sheet.match_duration_minutes,
          meta.match_format,
        ),
      }));
    } else if (data) {
      setSheet(data as MatchSheet);
    }
    setSaving(false);
  }

  async function assignPlayer(playerId: string) {
    if (!sheet || !picker) return;
    const chosen = players.find((p) => p.id === playerId);
    if (chosen && isPlayerInjured(chosen)) {
      reportError(
        `${chosen.name} est blessé encore ${chosen.injury_remaining_matches} jour(s).`,
      );
      return;
    }
    if (chosen && isPlayerIll(chosen)) {
      reportError(
        `${chosen.name} est malade encore ${chosen.illness_remaining_matches} jour(s).`,
      );
      return;
    }
    if (chosen && isPlayerSuspended(chosen)) {
      reportError(
        `${chosen.name} est suspendu encore ${chosen.suspension_remaining_matches} match(s) (carton rouge).`,
      );
      return;
    }
    setSaving(true);
    setError(null);

    const role = picker.kind === "starter" ? "starter" : "substitute";
    const slotIndex = picker.slotIndex;

    // Déjà sur ce poste exact → rien à faire
    const alreadyHere = selections.find(
      (s) =>
        s.player_id === playerId &&
        s.role === role &&
        s.slot_index === slotIndex,
    );
    if (alreadyHere) {
      setPicker(null);
      setSaving(false);
      return;
    }

    // Libère l'ancien poste du joueur (un joueur = une seule place)
    const previousPlacement = selections.find((s) => s.player_id === playerId);
    if (previousPlacement) {
      const { error: moveErr } = await supabase
        .from("match_sheet_players")
        .delete()
        .eq("id", previousPlacement.id);
      if (moveErr) {
        reportError(moveErr.message);
        setSaving(false);
        return;
      }
    }

    const existing = selections.find(
      (s) => s.role === role && s.slot_index === slotIndex,
    );

    if (existing) {
      const { error: delErr } = await supabase
        .from("match_sheet_players")
        .delete()
        .eq("id", existing.id);
      if (delErr) {
        reportError(delErr.message);
        setSaving(false);
        return;
      }
    }

    const { data, error: err } = await supabase
      .from("match_sheet_players")
      .insert({
        match_sheet_id: sheet.id,
        player_id: playerId,
        role,
        slot_index: slotIndex,
      })
      .select("*, player:players(*)")
      .single();

    if (err) reportError(err.message);
    else if (data) {
      setSelections((prev) => {
        const withoutOld = prev.filter(
          (s) =>
            s.player_id !== playerId &&
            !(s.role === role && s.slot_index === slotIndex),
        );
        return [...withoutOld, data as MatchSheetPlayer];
      });
      await supabase
        .from("match_sheets")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", sheet.id);
      flashSaved();
    }

    setPicker(null);
    setSaving(false);
  }

  async function clearSlot(target: NonNullable<SelectionTarget>) {
    if (!sheet) return;
    const role = target.kind === "starter" ? "starter" : "substitute";
    const existing = selections.find(
      (s) => s.role === role && s.slot_index === target.slotIndex,
    );
    if (!existing) return;

    setSaving(true);
    setError(null);
    const { error: err } = await supabase
      .from("match_sheet_players")
      .delete()
      .eq("id", existing.id);

    if (err) reportError(err.message);
    else {
      setSelections((prev) => prev.filter((s) => s.id !== existing.id));
    }
    setPicker(null);
    setSaving(false);
  }

  function nextSubSlot(): number {
    const used = new Set(substitutes.map((s) => s.slot_index));
    for (let i = 0; i < maxSubstitutes; i++) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  async function handleSetCaptain(player: Player) {
    if (!sheet) return;
    const already = meta.captain_player_id === player.id;
    const nextId = already ? null : player.id;
    setMeta((m) => ({ ...m, captain_player_id: nextId ?? "" }));
    setSaveStatus("saving");
    setError(null);

    const { data, error: err } = await supabase
      .from("match_sheets")
      .update({
        captain_player_id: nextId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sheet.id)
      .select()
      .single();

    if (err) {
      reportError(err.message);
      setSaveStatus("error");
      return;
    }
    if (data) setSheet(data as MatchSheet);
    setSaveStatus("saved");
    toastSuccess(
      already
        ? `Brassard retiré (${player.name})`
        : `${player.name} est capitaine`,
    );
    window.setTimeout(() => {
      setSaveStatus((s) => (s === "saved" ? "idle" : s));
    }, 1800);
  }

  async function handleSaveTypicalLineup() {
    if (!sheet) return;
    if (selections.length === 0) {
      reportError("Place au moins un joueur avant d’enregistrer l’onze type.");
      return;
    }

    setSaving(true);
    setError(null);
    setLineupMessage(null);

    const { error: saveErr } = await saveTypicalLineup({
      matchFormat,
      formation: formation.id,
      entries: selections.map((s) => ({
        player_id: s.player_id,
        role: s.role,
        slot_index: s.slot_index,
      })),
    });

    if (saveErr) {
      reportError(saveErr);
    } else {
      setHasTypicalLineup(true);
      setLineupMessage(
        `Onze type ${FORMAT_LABELS[matchFormat]} enregistré.`,
      );
    }
    setSaving(false);
  }

  async function handleLoadTypicalLineup() {
    if (!sheet) return;
    if (sheet.simulated_at) {
      reportError("Impossible de charger l’onze type : ce match est déjà joué.");
      return;
    }

    setSaving(true);
    setError(null);
    setLineupMessage(null);

    const typical = await fetchTypicalLineup(matchFormat);
    if (!typical || typical.entries.length === 0) {
      reportError(`Aucun onze type enregistré pour le ${FORMAT_LABELS[matchFormat]}.`);
      setHasTypicalLineup(false);
      setSaving(false);
      return;
    }

    const playersById = new Map(players.map((p) => [p.id, p]));
    const suspendedInTypical = typical.entries.filter((entry) => {
      const player = playersById.get(entry.player_id);
      return player ? isPlayerSuspended(player) : false;
    });
    if (suspendedInTypical.length > 0) {
      await removePlayersFromTypicalLineups(
        suspendedInTypical.map((e) => e.player_id),
      );
    }

    const usable = typical.entries.filter((entry) => {
      const player = playersById.get(entry.player_id);
      if (!player) return false;
      if (isPlayerUnavailable(player)) return false;
      if (entry.role === "starter" && entry.slot_index >= maxStarters) {
        return false;
      }
      if (entry.role === "substitute" && entry.slot_index >= maxSubstitutes) {
        return false;
      }
      return true;
    });

    // Un joueur ne peut apparaître qu’une fois
    const seen = new Set<string>();
    const unique = usable.filter((entry) => {
      if (seen.has(entry.player_id)) return false;
      seen.add(entry.player_id);
      return true;
    });

    if (unique.length === 0) {
      reportError(
        suspendedInTypical.length > 0
          ? "Aucun joueur disponible : des suspendus ont été retirés de l’onze type."
          : "Aucun joueur de l’onze type n’est disponible (blessés, suspendus ou absents).",
      );
      setHasTypicalLineup(false);
      setSaving(false);
      return;
    }

    const { error: formErr, data: formData } = await supabase
      .from("match_sheets")
      .update({
        formation: typical.formation,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sheet.id)
      .select()
      .single();

    if (formErr) {
      reportError(formErr.message);
      setSaving(false);
      return;
    }
    if (formData) setSheet(formData as MatchSheet);

    const { error: delErr } = await supabase
      .from("match_sheet_players")
      .delete()
      .eq("match_sheet_id", sheet.id);

    if (delErr) {
      reportError(delErr.message);
      setSaving(false);
      return;
    }

    const { data: inserted, error: insErr } = await supabase
      .from("match_sheet_players")
      .insert(
        unique.map((entry) => ({
          match_sheet_id: sheet.id,
          player_id: entry.player_id,
          role: entry.role,
          slot_index: entry.slot_index,
        })),
      )
      .select("*, player:players(*)");

    if (insErr) {
      reportError(insErr.message);
      setSelections([]);
      setSaving(false);
      return;
    }

    setSelections((inserted as MatchSheetPlayer[]) ?? []);
    setHasTypicalLineup(true);

    const skipped = typical.entries.length - unique.length;
    const redRemoved = suspendedInTypical.length;
    if (redRemoved > 0) {
      const redNames = suspendedInTypical
        .map((e) => playersById.get(e.player_id)?.name)
        .filter(Boolean);
      setLineupMessage(
        redNames.length === 1
          ? `Onze type chargé (${unique.length}) — ${redNames[0]} retiré (carton rouge), 1 joueur en moins.`
          : `Onze type chargé (${unique.length}) — ${redRemoved} suspendus retirés de l’onze type.`,
      );
    } else {
      setLineupMessage(
        skipped > 0
          ? `Onze type chargé (${unique.length} joueurs, ${skipped} indisponible${skipped > 1 ? "s" : ""} ignoré${skipped > 1 ? "s" : ""}).`
          : `Onze type chargé (${unique.length} joueur${unique.length > 1 ? "s" : ""}).`,
      );
    }
    setSaving(false);
  }

  const starterPlayers = useMemo(
    () =>
      [...startersBySlot.values()]
        .map((s) => s.player)
        .filter((p): p is Player => p != null)
        .filter((p) => !isPlayerUnavailable(p)),
    [startersBySlot],
  );

  const sheetSquad = useMemo(() => {
    const byId = new Map<string, Player>();
    for (const s of selections) {
      if (s.player && !isPlayerUnavailable(s.player)) {
        byId.set(s.player.id, s.player);
      }
    }
    return [...byId.values()];
  }, [selections]);

  function formatPlayerShareLine(player: Player) {
    const { firstName, lastName } = splitPlayerDisplayName(player.name);
    const number = String(player.jersey_number).padStart(2, " ");
    const captain =
      meta.captain_player_id && player.id === meta.captain_player_id
        ? " (C)"
        : "";
    if (lastName) {
      return `N°${number}  ${firstName} ${lastName}${captain}`;
    }
    return `N°${number}  ${firstName || player.name.trim() || "—"}${captain}`;
  }

  function buildMatchShareText() {
    const opponent = meta.opponent.trim() || "Adversaire";
    const score =
      sheet?.home_score !== null &&
      sheet?.away_score !== null &&
      sheet?.home_score !== undefined &&
      sheet?.away_score !== undefined
        ? `${sheet.home_score}-${sheet.away_score}`
        : "à jouer";
    const dateValue = meta.match_date || sheet?.match_date || "";
    const dateLabel = dateValue
      ? new Date(`${dateValue}T12:00:00`).toLocaleDateString("fr-FR", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null;

    const starters = [...startersBySlot.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, s]) => s.player)
      .filter((p): p is Player => Boolean(p));
    const subs = substitutes
      .map((s) => s.player)
      .filter((p): p is Player => Boolean(p))
      .sort((a, b) => a.jersey_number - b.jersey_number);

    const startersLines = starters.map(formatPlayerShareLine);
    const subsLines = subs.map(formatPlayerShareLine);

    return [
      "FEUILLE DE MATCH",
      `${teamName} vs ${opponent}`,
      meta.title.trim() ? `Titre : ${meta.title.trim()}` : null,
      dateLabel ? `Date : ${dateLabel}` : null,
      coachName ? `Entraîneur : ${coachName}` : null,
      `Score : ${score}`,
      `${FORMAT_LABELS[meta.match_format]} · ${meta.match_duration_minutes} min · ${
        meta.pitch_name.trim() || VENUE_LABELS[meta.venue]
      } · ${formation.name}`,
      "",
      "Composition (N° · Prénom Nom)",
      "",
      `Titulaires (${starters.length})`,
      ...(startersLines.length > 0 ? startersLines : ["—"]),
      "",
      `Remplaçants (${subs.length})`,
      ...(subsLines.length > 0 ? subsLines : ["—"]),
      ...(meta.match_instructions.trim()
        ? ["", "Consignes de match", meta.match_instructions.trim()]
        : []),
      ...formatSetPiecesShareLines(setPieces, (id) => {
        const p = selections.find((s) => s.player_id === id)?.player;
        return p ? `${p.jersey_number}. ${p.name}` : "—";
      }),
      ...(sheet?.home_score !== null &&
      sheet?.away_score !== null &&
      sheet?.home_score !== undefined &&
      sheet?.away_score !== undefined
        ? [
            "",
            buildMatchResultSummaryText({
              homeName: teamName,
              awayName: opponent,
              homeScore: sheet.home_score,
              awayScore: sheet.away_score,
              events: (sheet.simulation_events as SimulationEvent[]) ?? [],
              durationMinutes: meta.match_duration_minutes,
            }),
          ]
        : []),
      "",
      "Partagé depuis FootManager",
    ]
      .filter((line): line is string => line !== null)
      .join("\n");
  }

  async function handleShareMatch() {
    setError(null);
    if (startersBySlot.size === 0 && substitutes.length === 0) {
      toastInfo("Ajoute des joueurs à la feuille avant de partager.");
      return;
    }
    const text = buildMatchShareText();
    const result = await sharePreferWhatsApp({
      title: `${teamName} vs ${meta.opponent.trim() || "Adversaire"}`,
      text,
    });
    if (result === "unavailable") {
      reportError("Partage indisponible sur cet appareil.");
      return;
    }
    const message = shareResultMessage(result);
    if (message) toastInfo(message);
  }

  const matchEventMarks = useMemo(() => {
    const yellow = new Set<string>();
    const red = new Set<string>();
    const injured = new Set<string>();
    const subbedOut = new Set<string>();
    const subbedIn = new Set<string>();
    const events = (sheet?.simulation_events as SimulationEvent[]) ?? [];
    for (const event of events) {
      if (event.type === "yellow" && event.playerId) {
        yellow.add(event.playerId);
      }
      if (event.type === "red" && event.playerId) {
        red.add(event.playerId);
      }
      if (event.type === "injury" && event.playerId) {
        injured.add(event.playerId);
      }
      if (event.type === "sub") {
        if (event.playerId) subbedOut.add(event.playerId);
        if (event.replacementId) subbedIn.add(event.replacementId);
      }
    }
    return { yellow, red, injured, subbedOut, subbedIn };
  }, [sheet?.simulation_events]);

  const canSaveResult = starterPlayers.length >= 1;
  const saveResultBlockedMessage =
    starterPlayers.length < 1
      ? "Place au moins un titulaire pour enregistrer le résultat et attribuer les buts."
      : null;

  async function saveMatchResult(payload: {
    homeScore: number;
    awayScore: number;
    goals: GoalEntry[];
    awayGoals: AwayGoalEntry[];
    entryMode: GoalEntryMode;
    chronoGoals: ChronoGoalEntry[];
  }) {
    if (!sheet || !canSaveResult) {
      reportError(
        saveResultBlockedMessage ??
          "Impossible d'enregistrer le résultat pour le moment.",
      );
      return;
    }

    setSavingResult(true);
    setError(null);

    try {
      const firstRecording = !sheet.simulated_at;
      const previouslyInjured = players.filter((p) => isPlayerInjured(p));
      const previouslyIll = players.filter((p) => isPlayerIll(p));
      const previouslySuspended = players.filter((p) => isPlayerSuspended(p));
      const playersById = new Map(sheetSquad.map((p) => [p.id, p] as const));
      const events = buildManualResultEvents({
        homeName: teamName,
        awayName: meta.opponent.trim() || "Adversaire",
        homeScore: payload.homeScore,
        awayScore: payload.awayScore,
        goals: payload.goals,
        awayGoals: payload.awayGoals,
        entryMode: payload.entryMode,
        chronoGoals: payload.chronoGoals,
        playersById,
        durationMinutes: meta.match_duration_minutes,
      });

      const previousEvents =
        (sheet.simulation_events as SimulationEvent[]) ?? [];
      const careerErr = firstRecording
        ? await addCareerStats(events)
        : await syncCareerStatsOnResultEdit(previousEvents, events);
      if (careerErr) {
        reportError(careerErr);
        return;
      }

      const updatePayload = {
        home_score: payload.homeScore,
        away_score: payload.awayScore,
        simulation_events: events,
        simulated_at: sheet.simulated_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      let data: MatchSheet | null = null;
      let err: { message: string } | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await supabase
          .from("match_sheets")
          .update(updatePayload)
          .eq("id", sheet.id)
          .select()
          .single();
        data = (res.data as MatchSheet | null) ?? null;
        err = res.error;
        if (!err) break;
        const networkFail = /failed to fetch|networkerror|fetch/i.test(
          err.message,
        );
        if (!networkFail || attempt === 1) break;
        await new Promise((r) => setTimeout(r, 400));
      }

      if (err) {
        const networkFail = /failed to fetch|networkerror|fetch/i.test(
          err.message,
        );
        reportError(
          networkFail
            ? "Connexion à la base impossible. Vérifie ta connexion internet, puis réessaie."
            : err.message,
        );
        return;
      }

      if (data) setSheet(data);

      const opponentName = meta.opponent.trim();
      if (opponentName) {
        const leagueErr = await ensureLeagueTeamFromMatchOpponent({
          opponentName,
          opponentKitColor: meta.opponent_kit_color,
        });
        if (leagueErr) {
          reportError(leagueErr);
          return;
        }
      }

      if (firstRecording) {
        const recoveredPlayers: Player[] = [];
        for (const player of previouslyInjured) {
          const next = Math.max(0, (player.injury_remaining_matches ?? 0) - 1);
          await supabase
            .from("players")
            .update({
              injury_remaining_matches: next,
              updated_at: new Date().toISOString(),
            })
            .eq("id", player.id);

          if (next === 0) {
            recoveredPlayers.push({ ...player, injury_remaining_matches: 0 });
          }
        }

        for (const player of recoveredPlayers) {
          await restorePlayerToSlot(player);
        }

        for (const player of previouslyIll) {
          const next = Math.max(0, (player.illness_remaining_matches ?? 0) - 1);
          await supabase
            .from("players")
            .update({
              illness_remaining_matches: next,
              updated_at: new Date().toISOString(),
            })
            .eq("id", player.id);
        }

        for (const player of previouslySuspended) {
          const next = Math.max(
            0,
            (player.suspension_remaining_matches ?? 0) - 1,
          );
          await supabase
            .from("players")
            .update({
              suspension_remaining_matches: next,
              updated_at: new Date().toISOString(),
            })
            .eq("id", player.id);
        }

        const stillInjuredIds = previouslyInjured
          .filter((p) => (p.injury_remaining_matches ?? 0) - 1 > 0)
          .map((p) => p.id);
        const stillIllIds = previouslyIll
          .filter((p) => (p.illness_remaining_matches ?? 0) - 1 > 0)
          .map((p) => p.id);

        if (stillInjuredIds.length > 0) {
          const toClear = selections.filter((s) =>
            stillInjuredIds.includes(s.player_id),
          );
          for (const selection of toClear) {
            await rememberInjuryReturn(selection.player_id, {
              slot: selection.slot_index,
              role: selection.role,
              matchId: sheet.id,
            });
          }
          if (toClear.length > 0) {
            await supabase
              .from("match_sheet_players")
              .delete()
              .in(
                "id",
                toClear.map((s) => s.id),
              );
          }
        }

        if (stillIllIds.length > 0) {
          const toClearIll = selections.filter((s) =>
            stillIllIds.includes(s.player_id),
          );
          if (toClearIll.length > 0) {
            await supabase
              .from("match_sheet_players")
              .delete()
              .in(
                "id",
                toClearIll.map((s) => s.id),
              );
          }
        }
      }

      const [{ data: refreshedPlayers }, { data: selData }] = await Promise.all([
        supabase.from("players").select("*").order("jersey_number"),
        supabase
          .from("match_sheet_players")
          .select("*, player:players(*)")
          .eq("match_sheet_id", sheet.id),
      ]);
      if (refreshedPlayers) setPlayers(refreshedPlayers as Player[]);
      if (selData) setSelections(selData as MatchSheetPlayer[]);
      flashSaved("Résultat enregistré.");
      if (
        firstRecording &&
        payload.homeScore > payload.awayScore
      ) {
        setVictoryBadge({
          scoreLabel: `${payload.homeScore}-${payload.awayScore}`,
          opponent: meta.opponent.trim(),
        });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const networkFail = /failed to fetch|networkerror|fetch/i.test(message);
      reportError(
        networkFail
          ? "Connexion à la base impossible. Vérifie ta connexion internet, puis réessaie."
          : message,
      );
    } finally {
      setSavingResult(false);
    }
  }

  if (loading) {
    return (
      <p className="text-[var(--mist)]">Chargement de la feuille de match…</p>
    );
  }

  if (!sheet) {
    return (
      <div className="space-y-4">
        {error && (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        )}
        <p className="text-[var(--mist)]">
          Ce match n&apos;existe pas ou a été supprimé.
        </p>
      </div>
    );
  }

  const sheetTabLabels: Record<typeof sheetTab, string> = {
    infos: "Infos",
    compo: "Composition",
    convo: "Convocations",
    checklist: "Checklist",
    resultat: "Résultat",
  };

  const vestiaireStarters = [...startersBySlot.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, s]) => s.player)
    .filter((p): p is Player => Boolean(p))
    .map((p) => ({
      number: p.jersey_number,
      name: p.name,
      isCaptain: p.id === meta.captain_player_id,
    }));
  const vestiaireSubs = substitutes
    .map((s) => s.player)
    .filter((p): p is Player => Boolean(p))
    .sort((a, b) => a.jersey_number - b.jersey_number)
    .map((p) => ({
      number: p.jersey_number,
      name: p.name,
      isCaptain: p.id === meta.captain_player_id,
    }));

  return (
    <div className="space-y-4 sm:space-y-10">
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {offlineMode ? (
        <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          Hors ligne — feuille en cache (consultation). Les changements
          attendront le réseau.
        </p>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 space-y-1.5 sm:space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="min-w-0 break-words font-[family-name:var(--font-display)] text-xl uppercase tracking-wide text-white sm:text-2xl">
              {teamName}
              {meta.opponent ? ` vs ${meta.opponent}` : ""}
            </p>
            {sheet.home_score !== null && sheet.away_score !== null ? (
              <p className="score-display shrink-0">
                {sheet.home_score}-{sheet.away_score}
              </p>
            ) : null}
          </div>
          <p className="meta-secondary">
            {FORMAT_LABELS[meta.match_format]} · {meta.match_duration_minutes}{" "}
            min
            <span className="hidden sm:inline">
              {" · "}
              {meta.pitch_name.trim() || VENUE_LABELS[meta.venue]}
            </span>
          </p>
          {saveStatus === "saving" ? (
            <p className="text-xs text-[var(--mist)]">Enregistrement…</p>
          ) : null}
          {saveStatus === "saved" ? (
            <p className="text-xs font-semibold text-[var(--turf-bright)]">
              Enregistré
            </p>
          ) : null}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="tap-scale inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--line)] px-3 text-sm font-semibold text-white transition hover:bg-white/5 sm:flex-none sm:px-4 sm:py-2"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
              aria-hidden
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <path d="M14 14h3v3" />
              <path d="M21 14v7h-7" />
              <path d="M17 21h-3v-3" />
            </svg>
            QR
          </button>
          <button
            type="button"
            onClick={() => void handleShareMatch()}
            className="tap-scale inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--turf-bright)]/50 px-3 text-sm font-semibold text-[var(--turf-bright)] transition hover:bg-[var(--turf)]/20 sm:flex-none sm:px-4 sm:py-2"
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
      </div>

      <div
        role="tablist"
        aria-label="Sections de la feuille"
        className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-30 -mx-4 border-b border-[var(--line)] bg-[var(--ink)] px-3 py-2.5 sm:mx-0 sm:rounded-2xl sm:border sm:px-3 sm:py-3"
      >
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--mist)] sm:hidden">
          {sheetTabLabels[sheetTab]}
        </p>
        <div
          ref={tabStripRef}
          className="-mx-0.5 flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-0.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-5 sm:snap-none sm:overflow-visible"
        >
          {(
            [
              ["infos", "Infos"],
              ["compo", "Compo"],
              ["convo", "Convocs"],
              ["checklist", "Checklist"],
              ["resultat", "Résultat"],
            ] as const
          ).map(([id, label]) => {
            const active = sheetTab === id;
            const checkProg =
              id === "checklist" ? checklistProgress(checklist) : null;
            const fullLabel =
              id === "compo"
                ? "Composition"
                : id === "convo"
                  ? "Convocations"
                  : label;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={fullLabel}
                onClick={() => setSheetTab(id)}
                className={`min-h-11 shrink-0 snap-start rounded-xl px-3.5 py-2.5 text-center text-sm font-semibold transition active:scale-[0.98] sm:min-h-0 sm:min-w-0 sm:flex-1 sm:px-2 sm:text-[13px] md:px-4 md:text-sm ${
                  active
                    ? "bg-[var(--turf)] text-white shadow-[0_0_0_1px_rgba(61,214,165,0.25)]"
                    : "border border-[var(--line)] text-[var(--mist)] active:bg-white/10 sm:hover:bg-white/5 sm:hover:text-white"
                }`}
              >
                <span className="whitespace-nowrap sm:hidden">
                  {label}
                  {checkProg && checkProg.total > 0
                    ? ` ${checkProg.done}/${checkProg.total}`
                    : ""}
                </span>
                <span className="hidden sm:inline">
                  {fullLabel}
                  {checkProg && checkProg.total > 0
                    ? ` (${checkProg.done}/${checkProg.total})`
                    : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {sheetTab === "convo" && (
        <MatchCallupsPanel
          matchId={sheet.id}
          teamName={teamName}
          opponent={meta.opponent}
          matchDate={meta.match_date || sheet.match_date}
          pitchName={meta.pitch_name}
          venueLabel={VENUE_LABELS[meta.venue]}
          durationMinutes={meta.match_duration_minutes}
          callupInfo={meta.callup_info}
          players={players}
          onCallupInfoSaved={(value) => {
            setMeta((m) => ({ ...m, callup_info: value }));
            setSheet((prev) =>
              prev ? { ...prev, callup_info: value } : prev,
            );
          }}
        />
      )}

      {sheetTab === "checklist" && (
        <section className="surface-card space-y-4 p-4 sm:p-5">
          <div>
            <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
              Checklist jour J
            </p>
            <p className="text-xs text-[var(--mist)] sm:text-sm">
              Coche ce qui est prêt avant le coup d’envoi
              {checklist.length > 0
                ? ` · ${checklistProgress(checklist).done}/${checklistProgress(checklist).total} prêts`
                : ""}
            </p>
          </div>

          <ul className="space-y-2">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => void toggleChecklistItem(item)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-[0.97] ${
                    item.done
                      ? "border-[var(--turf-bright)]/50 bg-[var(--turf)]/30 text-[var(--turf-bright)]"
                      : "border-[var(--line)] text-[var(--mist)]"
                  }`}
                  aria-pressed={item.done}
                  aria-label={
                    item.done
                      ? `Décocher ${item.label}`
                      : `Cocher ${item.label}`
                  }
                >
                  {item.done ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5"
                      aria-hidden
                    >
                      <path d="M5 12.5 10 17.5 19 7" />
                    </svg>
                  ) : null}
                </button>
                <span
                  className={`min-w-0 flex-1 text-sm font-medium sm:text-base ${
                    item.done
                      ? "text-[var(--mist)] line-through"
                      : "text-white"
                  }`}
                >
                  {item.label}
                </span>
                <button
                  type="button"
                  onClick={() => void removeChecklistItem(item.id)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-300/80 transition active:bg-white/10"
                  aria-label={`Retirer ${item.label}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>

          <form
            onSubmit={(e) => void addChecklistItem(e)}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              value={checklistDraft}
              onChange={(e) => setChecklistDraft(e.target.value)}
              placeholder="Ajouter un élément (ex. glacière)…"
              className="field flex-1"
            />
            <button
              type="submit"
              disabled={saving || !checklistDraft.trim()}
              className="tap-scale btn-primary min-h-12 disabled:opacity-40 sm:min-h-11 sm:px-5"
            >
              Ajouter
            </button>
          </form>
        </section>
      )}

      {sheetTab === "infos" && (
      <>
      <section className="panel grid gap-3.5 sm:grid-cols-2 sm:gap-5 lg:grid-cols-5">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Titre
          </span>
          <input
            value={meta.title}
            onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
            className="min-h-11 rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-white outline-none focus:border-[var(--turf-bright)]"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Adversaire
          </span>
          <input
            value={meta.opponent}
            onChange={(e) =>
              setMeta((m) => ({ ...m, opponent: e.target.value }))
            }
            placeholder="Ex. OM"
            className="min-h-11 rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-white outline-none focus:border-[var(--turf-bright)]"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Date
          </span>
          <input
            type="date"
            value={meta.match_date}
            onChange={(e) =>
              setMeta((m) => ({ ...m, match_date: e.target.value }))
            }
            className="min-h-11 rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-white outline-none focus:border-[var(--turf-bright)]"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Terrain
          </span>
          <input
            value={meta.pitch_name}
            onChange={(e) =>
              setMeta((m) => ({ ...m, pitch_name: e.target.value }))
            }
            placeholder="Ex. Stade municipal"
            className="min-h-11 rounded-lg border border-[var(--line)] bg-[var(--ink)] px-3 py-2 text-white outline-none focus:border-[var(--turf-bright)]"
          />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            disabled={saving || saveStatus === "saving"}
            onClick={() => void saveMeta({ includeMemory: true })}
            className="btn-primary min-h-12 w-full disabled:opacity-60 sm:min-h-11"
          >
            {saveStatus === "saving"
              ? "Enregistrement…"
              : saveStatus === "saved"
                ? "Enregistré ✓"
                : "Enregistrer"}
          </button>
        </div>

        <div className="sm:col-span-2 lg:col-span-5 grid gap-4 sm:grid-cols-2">
          <KitColorPicker
            label="Maillot de mon équipe"
            value={meta.kit_color}
            onChange={(value) =>
              setMeta((m) => ({ ...m, kit_color: value }))
            }
          />
          <KitColorPicker
            label="Maillot adverse"
            value={meta.opponent_kit_color}
            onChange={(value) =>
              setMeta((m) => ({ ...m, opponent_kit_color: value }))
            }
          />
        </div>
      </section>

      <OpponentMemoryPanel
        opponentName={meta.opponent}
        registerSave={(fn) => {
          memorySaveRef.current = fn;
        }}
      />

      <section className="panel space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl tracking-wide text-white">
          Format du match
        </h2>
        <div className="flex flex-wrap gap-2">
          {MATCH_FORMATS.map((format) => (
            <button
              key={format}
              type="button"
              disabled={saving}
              onClick={() => void changeMatchFormat(format)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                meta.match_format === format
                  ? "bg-blue-500 text-white"
                  : "border border-[var(--line)] bg-[var(--ink)] text-[var(--mist)] hover:text-white"
              }`}
            >
              {FORMAT_LABELS[format]}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Durée du match
          </p>
          <div className="-mx-0.5 flex gap-2 overflow-x-auto px-0.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {MATCH_DURATION_OPTIONS.map((mins) => {
              const active = meta.match_duration_minutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  disabled={saving}
                  onClick={() => void changeMatchDuration(mins)}
                  className={`tap-scale min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40 ${
                    active
                      ? "bg-[var(--turf)] text-white"
                      : "border border-[var(--line)] text-[var(--mist)]"
                  }`}
                >
                  {mins} min
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-[var(--mist)]">
          Foot à 11 : min. {getMinStarters("11")} / max.{" "}
          {getMaxStarters("11")} titulaires, {getMaxSubstitutes("11")}{" "}
          remplaçants. Foot à 5 : min. {getMinStarters("5")} / max.{" "}
          {getMaxStarters("5")} titulaires, {getMaxSubstitutes("5")}{" "}
          remplaçants. Durée actuelle : {meta.match_duration_minutes} min.
        </p>
      </section>
      </>
      )}

      {sheetTab === "compo" && (
      <>
      <button
        type="button"
        onClick={() => setVestiaireOpen(true)}
        className="tap-scale flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--turf-bright)]/50 bg-[var(--turf)]/20 px-4 text-sm font-semibold text-[var(--turf-bright)] active:bg-[var(--turf)]/30"
      >
        Mode vestiaire
      </button>
      {meta.captain_player_id ? (
        <div className="rounded-2xl border border-[var(--turf-bright)]/30 bg-[var(--turf)]/10 px-4 py-3">
          <p className="text-sm text-[var(--turf-bright)]">
            Capitaine ·{" "}
            {selections.find((s) => s.player_id === meta.captain_player_id)
              ?.player?.name ?? "—"}
          </p>
        </div>
      ) : null}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--panel-solid)] p-3 sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
              Onze type
            </p>
            <p className="truncate text-xs text-[var(--mist)] sm:text-sm">
              {FORMAT_LABELS[matchFormat]} · 1 tap pour recharger
            </p>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving || selections.length === 0 || Boolean(sheet.simulated_at)}
              onClick={() => void handleSaveTypicalLineup()}
              className="tap-scale min-h-11 rounded-xl bg-[var(--turf-bright)] px-3 text-xs font-bold text-[var(--ink)] disabled:opacity-40 sm:min-h-12 sm:px-4 sm:text-sm"
            >
              Sauver
            </button>
            <button
              type="button"
              disabled={saving || !hasTypicalLineup || Boolean(sheet.simulated_at)}
              onClick={() => void handleLoadTypicalLineup()}
              className="tap-scale min-h-11 rounded-xl border border-white/20 px-3 text-xs font-semibold text-white disabled:opacity-40 sm:min-h-12 sm:px-4 sm:text-sm"
            >
              Charger
            </button>
          </div>
        </div>
        {sheet.simulated_at ? (
          <p className="mt-2 text-xs text-[var(--mist)]">
            Match déjà joué — onze type non modifiable ici.
          </p>
        ) : null}
        {lineupMessage ? (
          <p
            className={`mt-2 rounded-xl px-3 py-2 text-xs sm:text-sm ${
              /carton rouge|joueur en moins|retir/i.test(lineupMessage)
                ? "border border-amber-400/40 bg-amber-500/10 text-amber-100"
                : "text-[var(--turf-bright)]"
            }`}
          >
            {lineupMessage}
          </p>
        ) : null}
      </section>

      <section className="mx-auto w-full max-w-xl space-y-2.5">
        <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
          Formation
          <span className="ml-1.5 uppercase text-[var(--mist)]">
            — {teamName}
          </span>
        </h2>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {availableFormations.map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={saving}
              onClick={() => void changeFormation(f.id)}
              className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold ${
                formation.id === f.id
                  ? "bg-[var(--turf-bright)] text-[var(--ink)]"
                  : "border border-[var(--line)] bg-[var(--panel-solid)] text-[var(--mist)]"
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-xl space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
            Titulaires ({startersBySlot.size}/{maxStarters})
          </h2>
          <span className="shrink-0 text-xs text-[var(--mist)] sm:text-sm">
            {formation.name}
          </span>
        </div>

        <div className="pitch relative mx-auto aspect-[3/4] w-full overflow-hidden rounded-2xl border border-white/10 sm:aspect-[2/3]">
          <div className="pitch-markings pointer-events-none absolute" />
          <PitchGoals />
          {formation.slots.map((slot) => {
            const selected = startersBySlot.get(slot.index);
            const player = selected?.player;
            const hasYellow =
              player && matchEventMarks.yellow.has(player.id);
            const hasRed = player && matchEventMarks.red.has(player.id);
            const hasInjury =
              player && matchEventMarks.injured.has(player.id);
            const wasSubbedOut =
              player && matchEventMarks.subbedOut.has(player.id);
            const hasMarks =
              hasYellow || hasRed || hasInjury || wasSubbedOut;
            const isCaptain =
              Boolean(player) && player!.id === meta.captain_player_id;
            const shortName = player
              ? splitPlayerDisplayName(player.name).firstName || player.name
              : "Choisir";
            return (
              <div
                key={slot.index}
                style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                className="absolute z-10 flex w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 sm:w-24 sm:gap-1"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (player) {
                      setNameMenu({
                        player,
                        target: { kind: "starter", slotIndex: slot.index },
                      });
                    } else {
                      setPicker({ kind: "starter", slotIndex: slot.index });
                    }
                  }}
                  className="relative"
                  aria-label={
                    player
                      ? `Options pour ${player.name}`
                      : `Choisir poste ${slot.label}`
                  }
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-bold ${
                      player
                        ? isCaptain
                          ? "border-[var(--turf-bright)]"
                          : "border-white/90"
                        : "border-dashed border-white/50 bg-black/25 text-white/70"
                    }`}
                    style={
                      player
                        ? {
                            backgroundColor: meta.kit_color,
                            color: homeNumberColor,
                          }
                        : undefined
                    }
                  >
                    {player ? player.jersey_number : slot.label}
                  </span>
                  {hasMarks && (
                    <span className="absolute -right-2 -top-1 flex flex-col items-center gap-0.5">
                      {hasYellow && (
                        <CardIcon color="yellow" className="h-3.5 w-2.5" />
                      )}
                      {hasRed && (
                        <CardIcon color="red" className="h-3.5 w-2.5" />
                      )}
                      {hasInjury && (
                        <InjuryIcon className="h-3.5 w-3.5" />
                      )}
                      {wasSubbedOut && !hasInjury && (
                        <SubIcon className="h-3.5 w-3.5" />
                      )}
                    </span>
                  )}
                </button>
                {player ? (
                  <button
                    type="button"
                    onClick={() =>
                      setNameMenu({
                        player,
                        target: { kind: "starter", slotIndex: slot.index },
                      })
                    }
                    className="flex max-w-full items-center justify-center gap-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-medium text-white sm:px-1.5 sm:text-xs"
                    aria-label={`Options pour ${player.name}`}
                  >
                    {isCaptain ? (
                      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[var(--turf-bright)] text-[8px] font-black text-[var(--ink)]">
                        C
                      </span>
                    ) : null}
                    <span className="truncate sm:hidden">{shortName}</span>
                    <span className="hidden truncate sm:inline">
                      {player.name}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setPicker({ kind: "starter", slotIndex: slot.index })
                    }
                    className="max-w-full truncate rounded bg-black/70 px-1 py-0.5 text-[9px] font-medium text-white sm:px-1.5 sm:text-xs"
                  >
                    Choisir
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-center text-xs text-[var(--mist)]">
          Tape le maillot ou le nom pour changer ou mettre capitaine
        </p>
      </section>

      <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
              Remplaçants ({substitutes.length}/{maxSubstitutes})
            </h2>
            <button
              type="button"
              disabled={saving || nextSubSlot() < 0 || availablePlayers.length === 0}
              onClick={() => {
                const slot = nextSubSlot();
                if (slot >= 0) setPicker({ kind: "substitute", slotIndex: slot });
              }}
              className="tap-scale min-h-11 rounded-xl border border-[var(--turf-bright)]/45 px-3.5 text-sm font-semibold text-[var(--turf-bright)] disabled:opacity-40"
            >
              + Ajouter
            </button>
          </div>

          <ul className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: maxSubstitutes }).map((_, i) => {
              const selected = substitutes.find((s) => s.slot_index === i);
              const player = selected?.player;
              const hasYellow =
                player && matchEventMarks.yellow.has(player.id);
              const hasRed = player && matchEventMarks.red.has(player.id);
              const hasInjury =
                player && matchEventMarks.injured.has(player.id);
              const wasSubbedIn =
                player && matchEventMarks.subbedIn.has(player.id);
              const hasMarks =
                hasYellow || hasRed || hasInjury || wasSubbedIn;
              const isCaptain =
                Boolean(player) && player!.id === meta.captain_player_id;
              return (
                <li key={i}>
                  <div className="flex min-h-[3.75rem] w-full items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-2.5 py-2.5 sm:gap-3 sm:px-3.5 sm:py-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (player) {
                          setNameMenu({
                            player,
                            target: { kind: "substitute", slotIndex: i },
                          });
                        } else {
                          setPicker({ kind: "substitute", slotIndex: i });
                        }
                      }}
                      className="relative shrink-0"
                      aria-label={
                        player
                          ? `Options pour ${player.name}`
                          : `Choisir banc ${i + 1}`
                      }
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full border font-[family-name:var(--font-display)] text-base ${
                          isCaptain
                            ? "border-[var(--turf-bright)]"
                            : "border-white/40"
                        }`}
                        style={
                          player
                            ? {
                                backgroundColor: meta.kit_color,
                                color: homeNumberColor,
                              }
                            : {
                                backgroundColor: "var(--ink)",
                                color: "var(--mist)",
                              }
                        }
                      >
                        {player ? player.jersey_number : "—"}
                      </span>
                      {hasMarks && (
                        <span className="absolute -right-1 -top-1 flex flex-col gap-0.5">
                          {hasYellow && (
                            <CardIcon color="yellow" className="h-3 w-2" />
                          )}
                          {hasRed && (
                            <CardIcon color="red" className="h-3 w-2" />
                          )}
                          {hasInjury && (
                            <InjuryIcon className="h-3.5 w-3.5" />
                          )}
                          {wasSubbedIn && (
                            <SubIcon className="h-3.5 w-3.5" />
                          )}
                        </span>
                      )}
                    </button>
                    {player ? (
                      <button
                        type="button"
                        onClick={() =>
                          setNameMenu({
                            player,
                            target: { kind: "substitute", slotIndex: i },
                          })
                        }
                        className="min-w-0 flex-1 rounded-xl px-1 py-1 text-left active:bg-white/5"
                        aria-label={`Options pour ${player.name}`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {isCaptain ? (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--turf-bright)] text-[10px] font-black text-[var(--ink)]">
                              C
                            </span>
                          ) : null}
                          <span className="truncate font-medium text-white">
                            {player.name}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--mist)]">
                          {POSITION_LABELS[player.position]} · Pied{" "}
                          {FOOT_LABELS[player.preferred_foot] ?? "Droit"}
                          {isCaptain ? " · Capitaine" : ""}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setPicker({ kind: "substitute", slotIndex: i })
                        }
                        className="min-w-0 flex-1 rounded-xl px-1 py-1 text-left"
                      >
                        <span className="block truncate font-medium text-white">
                          Banc {i + 1}
                        </span>
                        <span className="text-xs text-[var(--mist)]">
                          Tape pour choisir
                        </span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {players.length === 0 && (
            <p className="text-sm text-[var(--mist)]">
              Ajoute d&apos;abord des joueurs dans l&apos;effectif.
            </p>
          )}
      </section>

      <SetPiecesPanel
        value={setPieces}
        squad={sheetSquad}
        disabled={saving || saveStatus === "saving" || offlineMode}
        onChange={(next) => {
          setSetPieces(next);
          setPiecesRef.current = next;
        }}
        onSave={(next) => {
          if (!sheet || !metaHydratedRef.current || offlineMode) return;
          const saved = parseMatchSetPieces(sheet.set_pieces);
          if (JSON.stringify(saved) === JSON.stringify(next)) return;
          void saveMeta({
            includeMemory: false,
            setPiecesOverride: next,
          });
        }}
      />

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
          Consignes de match
        </span>
        <textarea
          value={meta.match_instructions}
          onChange={(e) =>
            setMeta((m) => ({ ...m, match_instructions: e.target.value }))
          }
          onBlur={() => {
            if (!sheet || !metaHydratedRef.current) return;
            if (
              (sheet.match_instructions ?? "") ===
              meta.match_instructions.trim()
            ) {
              return;
            }
            void saveMeta({ includeMemory: false });
          }}
          rows={5}
          placeholder="Ex. Presser haut, cibler le latéral gauche, corners sur X…"
          className="field min-h-[7.5rem] resize-y"
        />
      </label>
      </>
      )}

      {sheetTab === "resultat" && (
      <>
      {injuredPlayers.length > 0 && (
        <p className="rounded-lg border border-orange-500/40 bg-orange-500/10 px-4 py-3 text-sm text-orange-100">
          Blessés indisponibles ({injuredPlayers.length}/{MAX_INJURED_PLAYERS})
          :{" "}
          {injuredPlayers
            .map(
              (p) =>
                `${p.name} (${p.injury_remaining_matches} jour${p.injury_remaining_matches > 1 ? "s" : ""})`,
            )
            .join(" · ")}
          {injuredPlayers.length >= MAX_INJURED_PLAYERS
            ? " — plafond atteint, pas de nouvelle blessure."
            : ""}
        </p>
      )}
      {illPlayers.length > 0 && (
        <p className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">
          Malades indisponibles :{" "}
          {illPlayers
            .map(
              (p) =>
                `${p.name} (${p.illness_remaining_matches} jour${p.illness_remaining_matches > 1 ? "s" : ""})`,
            )
            .join(" · ")}
        </p>
      )}
      {suspendedPlayers.length > 0 && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          Suspendus (carton rouge) :{" "}
          {suspendedPlayers
            .map(
              (p) =>
                `${p.name} (${p.suspension_remaining_matches} match${p.suspension_remaining_matches > 1 ? "s" : ""})`,
            )
            .join(" · ")}
        </p>
      )}
      {cautionedPlayers.length > 0 && (
        <p className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-100">
          Avertis :{" "}
          {cautionedPlayers
            .map(
              (p) =>
                `${p.name} (${p.yellow_cards} jaune${(p.yellow_cards ?? 0) > 1 ? "s" : ""})`,
            )
            .join(" · ")}
        </p>
      )}

      <MatchResultEntry
        homeName={teamName}
        awayName={meta.opponent.trim() || "Adversaire"}
        homeColor={meta.kit_color}
        awayColor={meta.opponent_kit_color}
        homeScore={sheet.home_score}
        awayScore={sheet.away_score}
        events={(sheet.simulation_events as SimulationEvent[]) ?? []}
        recordedAt={sheet.simulated_at}
        squad={sheetSquad}
        durationMinutes={meta.match_duration_minutes}
        matchDate={meta.match_date || null}
        venueLabel={
          meta.pitch_name.trim() || VENUE_LABELS[meta.venue] || null
        }
        saving={savingResult}
        canSave={canSaveResult}
        blockedMessage={saveResultBlockedMessage}
        onSave={(payload) => void saveMatchResult(payload)}
      />
      </>
      )}

      {vestiaireOpen ? (
        <VestiaireMode
          open
          onClose={() => setVestiaireOpen(false)}
          teamName={teamName}
          opponent={meta.opponent.trim() || "Adversaire"}
          captainName={
            selections.find((s) => s.player_id === meta.captain_player_id)
              ?.player?.name ?? null
          }
          instructions={meta.match_instructions ?? ""}
          setPieces={setPieces}
          resolvePlayerName={(id) => {
            const p = selections.find((s) => s.player_id === id)?.player;
            return p ? `${p.jersey_number}. ${p.name}` : "—";
          }}
          starters={vestiaireStarters}
          substitutes={vestiaireSubs}
          kitColor={meta.kit_color}
          numberColor={homeNumberColor}
          formationName={formation.name}
        />
      ) : null}

      {nameMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-4"
          onClick={() => setNameMenu(null)}
          role="presentation"
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-t-3xl border border-[var(--line)] bg-[var(--panel-solid)] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Options pour ${nameMenu.player.name}`}
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
              <span className="h-1 w-10 rounded-full bg-white/25" />
            </div>
            <div className="border-b border-[var(--line)] px-4 py-3.5">
              <h3 className="truncate font-semibold text-white">
                {nameMenu.player.name}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--mist)]">
                N°{nameMenu.player.jersey_number} ·{" "}
                {POSITION_LABELS[nameMenu.player.position]}
                {nameMenu.player.id === meta.captain_player_id
                  ? " · Capitaine"
                  : ""}
              </p>
            </div>
            <div className="space-y-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => {
                  const target = nameMenu.target;
                  setNameMenu(null);
                  setPicker(target);
                }}
                className="tap-scale flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-white/5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ink)] text-sm font-semibold text-[var(--turf-bright)]">
                  ↔
                </span>
                <span className="font-medium text-white">Changer le joueur</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const player = nameMenu.player;
                  setNameMenu(null);
                  void handleSetCaptain(player);
                }}
                className="tap-scale flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-white/5"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--turf-bright)] text-sm font-black text-[var(--ink)]">
                  C
                </span>
                <span className="font-medium text-white">
                  {nameMenu.player.id === meta.captain_player_id
                    ? "Retirer le brassard"
                    : "Mettre capitaine"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setNameMenu(null)}
                className="tap-scale min-h-11 w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--mist)] active:bg-white/10"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {picker && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-4"
          onClick={() => setPicker(null)}
          role="presentation"
        >
          <div
            className="max-h-[88vh] w-full max-w-md overflow-hidden rounded-t-3xl border border-[var(--line)] bg-[var(--panel-solid)] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Choisir un joueur"
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
              <span className="h-1 w-10 rounded-full bg-white/25" />
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3.5">
              <h3 className="min-w-0 truncate font-semibold text-white">
                {picker.kind === "starter"
                  ? `Poste ${formation.slots[picker.slotIndex]?.label ?? picker.slotIndex + 1}`
                  : `Remplaçant ${picker.slotIndex + 1}`}
              </h3>
              <button
                type="button"
                onClick={() => setPicker(null)}
                className="tap-scale min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-[var(--mist)] active:bg-white/10"
              >
                Fermer
              </button>
            </div>
            <div className="max-h-[min(70vh,32rem)] overflow-y-auto overscroll-contain p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {(picker.kind === "starter"
                ? startersBySlot.get(picker.slotIndex)
                : substitutes.find((s) => s.slot_index === picker.slotIndex)) && (
                <button
                  type="button"
                  onClick={() => void clearSlot(picker)}
                  className="tap-scale mb-2 min-h-12 w-full rounded-xl border border-red-500/30 px-3 py-3 text-left text-sm font-medium text-red-200 active:bg-red-500/10"
                >
                  Retirer le joueur de ce poste
                </button>
              )}
              {availablePlayers.length === 0 && placedPlayers.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-[var(--mist)]">
                  Plus de joueurs disponibles. Ajoute-en dans l&apos;effectif
                  ou libère un poste.
                </p>
              ) : (
                <>
                  {availablePlayers.map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      disabled={saving}
                      onClick={() => void assignPlayer(player.id)}
                      className="tap-scale flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-white/5 disabled:opacity-50"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-base text-[var(--turf-bright)]">
                        {player.jersey_number}
                      </span>
                      <span className="min-w-0">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium text-white">
                            {player.name}
                          </span>
                        </span>
                        <span className="text-xs text-[var(--mist)]">
                          {POSITION_LABELS[player.position]} · Pied{" "}
                          {FOOT_LABELS[player.preferred_foot] ?? "Droit"}
                        </span>
                      </span>
                    </button>
                  ))}
                  {placedPlayers.length > 0 && (
                    <div className="mt-2 border-t border-[var(--line)] pt-2">
                      <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                        Déjà dans la compo — toucher pour déplacer
                      </p>
                      {placedPlayers.map((player) => (
                        <button
                          key={`placed-${player.id}`}
                          type="button"
                          disabled={saving}
                          onClick={() => void assignPlayer(player.id)}
                          className="tap-scale flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-3 text-left active:bg-white/5 disabled:opacity-50"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-base text-[var(--turf-bright)]">
                            {player.jersey_number}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-white">
                              {player.name}
                            </span>
                            <span className="text-xs text-amber-200">
                              {placementLabelByPlayerId.get(player.id) ??
                                "Déjà placé"}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {injuredPlayers.length > 0 && (
                <p className="mt-2 border-t border-[var(--line)] px-3 py-3 text-xs text-orange-200">
                  Blessés non sélectionnables :{" "}
                  {injuredPlayers
                    .map(
                      (p) =>
                        `${p.name} (${p.injury_remaining_matches} jour${p.injury_remaining_matches > 1 ? "s" : ""})`,
                    )
                    .join(", ")}
                </p>
              )}
              {illPlayers.length > 0 && (
                <p className="mt-2 border-t border-[var(--line)] px-3 py-3 text-xs text-violet-200">
                  Malades non sélectionnables :{" "}
                  {illPlayers
                    .map(
                      (p) =>
                        `${p.name} (${p.illness_remaining_matches} jour${p.illness_remaining_matches > 1 ? "s" : ""})`,
                    )
                    .join(", ")}
                </p>
              )}
              {suspendedPlayers.length > 0 && (
                <p className="mt-2 border-t border-[var(--line)] px-3 py-3 text-xs text-red-200">
                  Suspendus (carton rouge) :{" "}
                  {suspendedPlayers
                    .map(
                      (p) =>
                        `${p.name} (${p.suspension_remaining_matches} match${p.suspension_remaining_matches > 1 ? "s" : ""})`,
                    )
                    .join(", ")}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {sheet ? (
        <MatchSheetQrModal
          matchId={sheet.id}
          existingToken={sheet.share_token}
          opponent={meta.opponent}
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          onToken={(token) =>
            setSheet((prev) => (prev ? { ...prev, share_token: token } : prev))
          }
        />
      ) : null}

      <VictoryBadge
        open={Boolean(victoryBadge)}
        scoreLabel={victoryBadge?.scoreLabel ?? ""}
        opponent={victoryBadge?.opponent ?? ""}
        onDone={() => setVictoryBadge(null)}
      />
    </div>
  );
}
