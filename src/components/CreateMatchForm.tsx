"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { KitColorPicker } from "@/components/KitColorPicker";
import {
  getDefaultFormationId,
  getFormationsForFormat,
} from "@/lib/formations";
import {
  DEFAULT_KIT_COLOR,
  DEFAULT_OPPONENT_KIT_COLOR,
} from "@/lib/kit-colors";
import { readHiddenLeagueTeams } from "@/lib/league-hidden";
import { normalizeTeamKey } from "@/lib/standings";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import {
  defaultDurationForFormat,
  MATCH_DURATION_OPTIONS,
} from "@/lib/match-duration";
import {
  FORMAT_LABELS,
  MATCH_FORMATS,
  type MatchFormat,
  type MatchSheet,
} from "@/lib/types";

type FormState = {
  title: string;
  opponent: string;
  match_date: string;
  match_format: MatchFormat;
  match_duration_minutes: number;
  formation: string;
  opponent_formation: string;
  pitch_name: string;
  kit_color: string;
  opponent_kit_color: string;
};

type LeagueOpponent = {
  id: string;
  name: string;
  kitColor: string | null;
};

const emptyForm: FormState = {
  title: "",
  opponent: "",
  match_date: "",
  match_format: "11",
  match_duration_minutes: defaultDurationForFormat("11"),
  formation: "4-3-3",
  opponent_formation: "4-3-3",
  pitch_name: "",
  kit_color: DEFAULT_KIT_COLOR,
  opponent_kit_color: DEFAULT_OPPONENT_KIT_COLOR,
};

export function CreateMatchForm() {
  const router = useRouter();
  const [teamName, setTeamName] = useState("Mon équipe");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [leagueOpponents, setLeagueOpponents] = useState<LeagueOpponent[]>([]);
  const [loadingOpponents, setLoadingOpponents] = useState(true);
  const [customOpponent, setCustomOpponent] = useState(false);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    void (async () => {
      const profile = await fetchTeamProfile();
      setTeamName(profile.name);
      setForm((prev) => ({ ...prev, kit_color: profile.kitColor }));

      const hidden = new Set(readHiddenLeagueTeams());
      const myKey = normalizeTeamKey(profile.name);

      const { data } = await supabase
        .from("league_teams")
        .select("id, name, kit_color")
        .order("name", { ascending: true });

      const rows = (
        (data as { id: string; name: string; kit_color: string | null }[]) ??
        []
      )
        .map((t) => ({
          id: t.id,
          name: t.name.trim(),
          kitColor: t.kit_color,
        }))
        .filter((t) => {
          const key = normalizeTeamKey(t.name);
          if (!key || key === myKey) return false;
          if (hidden.has(key)) return false;
          return true;
        });

      setLeagueOpponents(rows);
      setLoadingOpponents(false);
    })();
  }, []);

  const selectedLeagueId = useMemo(() => {
    if (customOpponent) return null;
    const key = normalizeTeamKey(form.opponent);
    if (!key) return null;
    return (
      leagueOpponents.find((t) => normalizeTeamKey(t.name) === key)?.id ?? null
    );
  }, [customOpponent, form.opponent, leagueOpponents]);

  const canSubmit = form.opponent.trim().length > 0 && !saving;

  function pickLeagueOpponent(team: LeagueOpponent) {
    setCustomOpponent(false);
    setForm((f) => ({
      ...f,
      opponent: team.name,
      opponent_kit_color: team.kitColor || DEFAULT_OPPONENT_KIT_COLOR,
    }));
  }

  function enableCustomOpponent() {
    setCustomOpponent(true);
    setForm((f) => ({
      ...f,
      opponent: "",
      opponent_kit_color: DEFAULT_OPPONENT_KIT_COLOR,
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const opponent = form.opponent.trim();
    if (!opponent) {
      setError("Choisis un adversaire de la poule, ou saisis un nom.");
      setSaving(false);
      return;
    }

    const title =
      form.title.trim() || `${teamName} vs ${opponent}`;

    const { data, error: err } = await supabase
      .from("match_sheets")
      .insert({
        title,
        opponent,
        match_date: form.match_date || null,
        match_format: form.match_format,
        match_duration_minutes: form.match_duration_minutes,
        formation: form.formation,
        opponent_formation: form.opponent_formation,
        venue: "domicile",
        pitch_name: form.pitch_name.trim() || null,
        kit_color: form.kit_color,
        opponent_kit_color: form.opponent_kit_color,
      })
      .select()
      .single();

    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    router.push(`/matchs/${(data as MatchSheet).id}`);
  }

  return (
    <form
      onSubmit={handleCreate}
      className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:pb-0"
    >
      {error ? (
        <p className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {/* 1. Adversaire */}
      <section className="panel space-y-3 !p-3.5 sm:!p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--mist)]">
              1 · Adversaire
            </p>
            <p className="mt-1 text-sm font-medium text-white">
              Équipe de ta poule
            </p>
          </div>
          {!loadingOpponents && leagueOpponents.length > 0 ? (
            <p className="shrink-0 text-xs text-[var(--mist)]">
              {leagueOpponents.length}
            </p>
          ) : null}
        </div>

        {loadingOpponents ? (
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--ink-elevated)]/60"
              />
            ))}
          </div>
        ) : leagueOpponents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--line)] px-4 py-4 text-sm text-[var(--mist)]">
            Aucune équipe dans ta poule. Ajoute-en dans Ligue, ou saisis un nom.
          </p>
        ) : (
          <div
            role="listbox"
            aria-label="Équipes de la poule"
            className="grid grid-cols-2 gap-2 sm:grid-cols-3"
          >
            {leagueOpponents.map((team) => {
              const active = selectedLeagueId === team.id;
              return (
                <button
                  key={team.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => pickLeagueOpponent(team)}
                  className={`tap-scale flex min-h-[3.5rem] items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                    active
                      ? "border-[var(--turf-bright)]/55 bg-[var(--turf)]/25 text-white shadow-[0_8px_22px_var(--turf-glow)]"
                      : "border-[var(--line)] bg-[var(--ink-elevated)] text-[var(--mist)]"
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                    style={{
                      backgroundColor:
                        team.kitColor || DEFAULT_OPPONENT_KIT_COLOR,
                    }}
                    aria-hidden
                  />
                  <span className="line-clamp-2 text-sm font-semibold leading-snug">
                    {team.name}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={enableCustomOpponent}
              className={`tap-scale flex min-h-[3.5rem] items-center justify-center rounded-2xl border px-3 text-sm font-semibold transition active:scale-[0.98] ${
                customOpponent
                  ? "border-[var(--turf-bright)]/55 bg-[var(--turf)]/25 text-white"
                  : "border-dashed border-[var(--line-strong)] text-[var(--mist)]"
              }`}
            >
              Autre…
            </button>
          </div>
        )}

        {(customOpponent || leagueOpponents.length === 0) && (
          <label className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Nom
            </span>
            <input
              required
              value={form.opponent}
              onChange={(e) =>
                setForm((f) => ({ ...f, opponent: e.target.value }))
              }
              placeholder="Ex. OM"
              autoComplete="off"
              className="field"
              autoFocus={customOpponent}
            />
          </label>
        )}
      </section>

      {/* 2. Essentiels */}
      <section className="panel space-y-4 !p-3.5 sm:!p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--mist)]">
          2 · Match
        </p>

        <label className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Date
          </span>
          <input
            type="date"
            value={form.match_date}
            onChange={(e) =>
              setForm((f) => ({ ...f, match_date: e.target.value }))
            }
            className="field"
          />
        </label>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Format
          </p>
          <div className="grid grid-cols-2 gap-2">
            {MATCH_FORMATS.map((format) => {
              const active = form.match_format === format;
              return (
                <button
                  key={format}
                  type="button"
                  onClick={() => {
                    const defaultFormation = getDefaultFormationId(format);
                    setForm((f) => ({
                      ...f,
                      match_format: format,
                      match_duration_minutes: defaultDurationForFormat(format),
                      formation: defaultFormation,
                      opponent_formation: defaultFormation,
                    }));
                  }}
                  className={`tap-scale min-h-12 rounded-2xl border text-sm font-semibold transition active:scale-[0.98] ${
                    active
                      ? "border-transparent bg-[var(--turf-bright)] text-[var(--ink)]"
                      : "border-[var(--line)] bg-[var(--ink-elevated)] text-[var(--mist)]"
                  }`}
                >
                  {FORMAT_LABELS[format]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Durée du match
          </p>
          <div className="-mx-0.5 flex gap-2 overflow-x-auto px-0.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {MATCH_DURATION_OPTIONS.map((mins) => {
              const active = form.match_duration_minutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({ ...f, match_duration_minutes: mins }))
                  }
                  className={`tap-scale min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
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
          <p className="text-[11px] text-[var(--mist)]">
            Par défaut : {defaultDurationForFormat(form.match_format)} min pour
            ce format.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Ma formation
          </p>
          <div className="-mx-0.5 flex gap-2 overflow-x-auto px-0.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {getFormationsForFormat(form.match_format).map((f) => {
              const active = form.formation === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, formation: f.id }))}
                  className={`tap-scale min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
                    active
                      ? "bg-[var(--turf)] text-white"
                      : "border border-[var(--line)] bg-[var(--ink-elevated)] text-[var(--mist)]"
                  }`}
                >
                  {f.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Options */}
      <section className="panel !p-0 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="tap-scale flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-3 text-left sm:px-5"
          aria-expanded={showMore}
        >
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--mist)]">
              3 · Options
            </span>
            <span className="text-sm font-medium text-white">
              Stade, titre, maillots…
            </span>
          </span>
          <span className="text-lg text-[var(--mist)]" aria-hidden>
            {showMore ? "−" : "+"}
          </span>
        </button>

        {showMore ? (
          <div className="space-y-4 border-t border-[var(--line)] px-3.5 pb-4 pt-3 sm:px-5 sm:pb-5">
            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
                Stade
              </span>
              <input
                value={form.pitch_name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, pitch_name: e.target.value }))
                }
                placeholder="Ex. Stade municipal"
                autoComplete="off"
                className="field"
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
                Titre (optionnel)
              </span>
              <input
                value={form.title}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="Ex. 16e de finale"
                className="field"
              />
            </label>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
                Formation adverse
              </p>
              <div className="-mx-0.5 flex gap-2 overflow-x-auto px-0.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {getFormationsForFormat(form.match_format).map((f) => {
                  const active = form.opponent_formation === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          opponent_formation: f.id,
                        }))
                      }
                      className={`tap-scale min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
                        active
                          ? "bg-amber-300 text-[var(--ink)]"
                          : "border border-[var(--line)] bg-[var(--ink-elevated)] text-[var(--mist)]"
                      }`}
                    >
                      {f.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <KitColorPicker
              label="Maillot de mon équipe"
              value={form.kit_color}
              onChange={(value) =>
                setForm((f) => ({ ...f, kit_color: value }))
              }
            />
            <KitColorPicker
              label="Maillot adverse"
              value={form.opponent_kit_color}
              onChange={(value) =>
                setForm((f) => ({ ...f, opponent_kit_color: value }))
              }
            />
          </div>
        ) : null}
      </section>

      {/* Desktop actions */}
      <div className="hidden gap-3 sm:flex sm:flex-wrap">
        <button
          type="submit"
          disabled={!canSubmit}
          className="btn-primary disabled:opacity-50"
        >
          {saving ? "Création…" : "Créer le match"}
        </button>
        <button
          type="button"
          onClick={() => router.push("/matchs")}
          className="btn-ghost"
        >
          Annuler
        </button>
      </div>

      {/* Mobile sticky CTA — au-dessus de la barre de navigation */}
      <div className="mobile-sticky-cta fixed inset-x-0 bottom-[calc(4.85rem+env(safe-area-inset-bottom))] z-30 border-t border-[var(--line)] bg-[var(--ink)] px-4 py-2.5 sm:hidden">
        <div className="mx-auto flex max-w-xl gap-2">
          <button
            type="button"
            onClick={() => router.push("/matchs")}
            className="tap-scale min-h-12 flex-1 rounded-xl border border-[var(--line)] text-sm font-semibold text-[var(--mist)]"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="tap-scale min-h-12 flex-[1.6] rounded-xl bg-[var(--turf-bright)] text-sm font-bold text-[var(--ink)] disabled:opacity-45"
          >
            {saving ? "Création…" : "Créer"}
          </button>
        </div>
      </div>
    </form>
  );
}
