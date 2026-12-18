"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { readHiddenLeagueTeams } from "@/lib/league-hidden";
import { buildStandings, type MatchForStandings } from "@/lib/standings";
import {
  computeWinStreaks,
  formatCurrentWinStreak,
  resultFromScores,
  type MatchResult,
} from "@/lib/streaks";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import type { LeagueTeamSeed } from "@/lib/standings";

type DashState = {
  loading: boolean;
  error: string | null;
  teamName: string;
  leagueLeader: string | null;
  leaderPoints: number | null;
  tasksDone: number;
  tasksTotal: number;
  nextTask: string | null;
  seasonWins: number;
  seasonDraws: number;
  seasonLosses: number;
  seasonPlayed: number;
  currentWinStreak: number;
};

function DashCard({
  href,
  eyebrow,
  title,
  detail,
  empty,
}: {
  href: string;
  eyebrow: string;
  title: string;
  detail?: string | null;
  empty?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`surface-card flex min-h-[6.25rem] flex-col justify-between p-4 sm:min-h-[7.75rem] ${
        empty ? "opacity-70" : ""
      }`}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--turf-bright)]/90">
        {eyebrow}
      </p>
      <div className="mt-2 space-y-1.5 sm:mt-3">
        <p
          className={`font-[family-name:var(--font-display)] text-[1.7rem] leading-none tracking-wide sm:text-[1.85rem] ${
            empty ? "text-[var(--mist)]" : "text-white"
          }`}
        >
          {title}
        </p>
        {detail ? (
          <p className="text-base font-semibold text-[var(--turf-bright)]">
            {detail}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

export function HomeDashboard() {
  const [state, setState] = useState<DashState>({
    loading: true,
    error: null,
    teamName: "Mon équipe",
    leagueLeader: null,
    leaderPoints: null,
    tasksDone: 0,
    tasksTotal: 0,
    nextTask: null,
    seasonWins: 0,
    seasonDraws: 0,
    seasonLosses: 0,
    seasonPlayed: 0,
    currentWinStreak: 0,
  });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const profile = await fetchTeamProfile();
      const hidden = readHiddenLeagueTeams();

      const [sheetsRes, leagueRes, objectivesRes] = await Promise.all([
        supabase
          .from("match_sheets")
          .select(
            "opponent, home_score, away_score, match_format, kit_color, opponent_kit_color, match_date, simulated_at, updated_at",
          )
          .not("home_score", "is", null)
          .not("away_score", "is", null)
          .order("match_date", { ascending: true, nullsFirst: false }),
        supabase
          .from("league_teams")
          .select(
            "id, name, kit_color, won, drawn, lost, goals_for, goals_against, points",
          ),
        supabase
          .from("season_objectives")
          .select("title, done, metric, target, sort_order, created_at")
          .order("sort_order", { ascending: true }),
      ]);

      const firstErr =
        sheetsRes.error?.message ||
        leagueRes.error?.message ||
        objectivesRes.error?.message ||
        null;
      if (firstErr) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: firstErr,
        }));
        return;
      }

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

      const leagueTeams: LeagueTeamSeed[] = (
        (leagueRes.data as DbTeam[]) ?? []
      ).map((t) => ({
        id: t.id,
        name: t.name,
        kitColor: t.kit_color,
        won: t.won ?? 0,
        drawn: t.drawn ?? 0,
        lost: t.lost ?? 0,
        goalsFor: t.goals_for ?? 0,
        goalsAgainst: t.goals_against ?? 0,
        points: t.points ?? 0,
      }));

      const standings = buildStandings(
        (sheetsRes.data as MatchForStandings[]) ?? [],
        profile.name,
        profile.kitColor,
        "all",
        leagueTeams,
        hidden,
      );
      const leader = standings[0] ?? null;

      const tasks = (
        (objectivesRes.data as {
          title: string;
          done: boolean;
          metric: string | null;
          target: number | null;
        }[]) ?? []
      ).filter((o) => !(o.metric && o.target != null && o.target > 0));
      const tasksDone = tasks.filter((o) => o.done).length;
      const nextTask =
        tasks.find((o) => !o.done)?.title ??
        (tasks.length > 0 ? "Tous atteints" : null);

      type SheetRow = MatchForStandings & {
        match_date?: string | null;
        simulated_at?: string | null;
        updated_at?: string | null;
      };

      const sheets = [...((sheetsRes.data as SheetRow[]) ?? [])].sort(
        (a, b) => {
          const da = a.match_date || a.simulated_at || a.updated_at || "";
          const db = b.match_date || b.simulated_at || b.updated_at || "";
          return da.localeCompare(db);
        },
      );

      let seasonWins = 0;
      let seasonDraws = 0;
      let seasonLosses = 0;
      const results: MatchResult[] = [];
      for (const m of sheets) {
        const result = resultFromScores(m.home_score, m.away_score);
        if (!result) continue;
        results.push(result);
        if (result === "W") seasonWins += 1;
        else if (result === "L") seasonLosses += 1;
        else seasonDraws += 1;
      }
      const { current: currentWinStreak } = computeWinStreaks(results);

      setState({
        loading: false,
        error: null,
        teamName: profile.name,
        leagueLeader: leader?.name ?? null,
        leaderPoints: leader?.points ?? null,
        tasksDone,
        tasksTotal: tasks.length,
        nextTask,
        seasonWins,
        seasonDraws,
        seasonLosses,
        seasonPlayed: seasonWins + seasonDraws + seasonLosses,
        currentWinStreak,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : "Impossible de charger le tableau de bord.",
      }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.loading) {
    return (
      <section className="space-y-3" aria-busy="true">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--mist)]">
          Tableau de bord
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="min-h-[5.75rem] animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--panel-solid)]"
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="animate-fade space-y-3">
      <div className="flex items-end justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mist)]">
          Tableau de bord
        </p>
        <p className="truncate text-xs font-medium text-[var(--turf-bright)]">
          {state.teamName}
        </p>
      </div>

      {state.error ? (
        <div className="flex flex-col gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-200">{state.error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="tap-scale shrink-0 text-sm font-semibold text-[var(--turf-bright)]"
          >
            Réessayer
          </button>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <DashCard
          href="/bilan"
          eyebrow="Bilan"
          title={
            state.seasonPlayed > 0
              ? `${state.seasonWins}V ${state.seasonDraws}N ${state.seasonLosses}D`
              : "Terrain libre"
          }
          detail={
            state.seasonPlayed > 0
              ? formatCurrentWinStreak(state.currentWinStreak) ??
                `${state.seasonPlayed} match${state.seasonPlayed > 1 ? "s" : ""}`
              : "Le premier coup d’envoi attend"
          }
          empty={state.seasonPlayed === 0}
        />
        <DashCard
          href="/ligue"
          eyebrow="Ligue"
          title={state.leagueLeader ?? "Pas de classement"}
          detail={
            state.leaderPoints !== null
              ? `${state.leaderPoints} pt${state.leaderPoints > 1 ? "s" : ""}`
              : "Voir la ligue"
          }
          empty={!state.leagueLeader}
        />
        <DashCard
          href="/objectifs"
          eyebrow="Objectifs"
          title={
            state.nextTask ??
            (state.tasksTotal === 0 ? "Aucun objectif" : "Tous atteints")
          }
          detail={
            state.tasksTotal > 0
              ? `${state.tasksDone} / ${state.tasksTotal}`
              : "Définir"
          }
          empty={state.tasksTotal === 0}
        />
      </div>
    </section>
  );
}
