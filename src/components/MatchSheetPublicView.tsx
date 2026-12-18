"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import { FORMATIONS } from "@/lib/formations";
import { formatMatchDate } from "@/lib/match-date";
import {
  parseMatchSetPieces,
  SET_PIECE_KIND_LABELS,
  SET_PIECE_ROLE_FIELDS_BY_KIND,
} from "@/lib/set-pieces";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import {
  FORMAT_LABELS,
  VENUE_LABELS,
  type MatchSheet,
  type MatchSheetPlayer,
  type Player,
} from "@/lib/types";

type Props = { token: string };

type PublicRow = MatchSheetPlayer & { player: Player | null };

export function MatchSheetPublicView({ token }: Props) {
  const [sheet, setSheet] = useState<MatchSheet | null>(null);
  const [rows, setRows] = useState<PublicRow[]>([]);
  const [teamName, setTeamName] = useState("Mon équipe");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [{ data, error: err }, profile] = await Promise.all([
      supabase
        .from("match_sheets")
        .select("*")
        .eq("share_token", token)
        .maybeSingle(),
      fetchTeamProfile(),
    ]);

    setTeamName(profile.name);
    setLogoUrl(profile.logoUrl);

    if (err) {
      setError(err.message);
      setSheet(null);
      setRows([]);
      setLoading(false);
      return;
    }
    if (!data) {
      setError("Lien invalide ou feuille introuvable.");
      setSheet(null);
      setRows([]);
      setLoading(false);
      return;
    }

    const match = data as MatchSheet;
    setSheet(match);

    const { data: selData, error: selErr } = await supabase
      .from("match_sheet_players")
      .select("*, player:players(*)")
      .eq("match_sheet_id", match.id);

    if (selErr) {
      setError(selErr.message);
      setRows([]);
    } else {
      setRows((selData as PublicRow[]) ?? []);
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const starters = useMemo(
    () =>
      rows
        .filter((r) => r.role === "starter" && r.player)
        .sort((a, b) => a.slot_index - b.slot_index),
    [rows],
  );
  const subs = useMemo(
    () =>
      rows
        .filter((r) => r.role === "substitute" && r.player)
        .sort(
          (a, b) =>
            (a.player?.jersey_number ?? 0) - (b.player?.jersey_number ?? 0),
        ),
    [rows],
  );

  const setPieces = useMemo(
    () => parseMatchSetPieces(sheet?.set_pieces),
    [sheet?.set_pieces],
  );

  const playerById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const r of rows) {
      if (r.player) map.set(r.player.id, r.player);
    }
    return map;
  }, [rows]);

  if (loading) {
    return (
      <p className="p-6 text-center text-sm text-[var(--mist)]">Chargement…</p>
    );
  }

  if (error || !sheet) {
    return (
      <div className="mx-auto max-w-lg space-y-3 px-4 py-10 text-center">
        <p className="font-[family-name:var(--font-display)] text-2xl text-white">
          Lien introuvable
        </p>
        <p className="text-sm text-[var(--mist)]">
          {error ?? "Cette feuille n’est pas disponible."}
        </p>
      </div>
    );
  }

  const formation =
    FORMATIONS.find((f) => f.id === sheet.formation) ?? FORMATIONS[0]!;
  const scoreReady =
    sheet.home_score !== null && sheet.away_score !== null;
  const opponent = sheet.opponent?.trim() || "Adversaire";

  function playerLine(player: Player) {
    const cap =
      sheet!.captain_player_id && player.id === sheet!.captain_player_id
        ? " (C)"
        : "";
    return `${player.jersey_number}. ${player.name}${cap}`;
  }

  function roleLabel(playerId: string | null) {
    if (!playerId) return "—";
    const p = playerById.get(playerId);
    return p ? `${p.jersey_number}. ${p.name}` : "—";
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-4 pb-10 sm:py-8">
      <header className="space-y-3 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--mist)]">
          Feuille de match · lecture seule
        </p>
        <div className="flex flex-col items-center gap-2">
          <ClubLogo src={logoUrl} alt={teamName} size="md" />
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white">
            {teamName}
          </h1>
          <p className="text-lg font-semibold text-[var(--turf-bright)]">
            vs {opponent}
          </p>
        </div>
        <p className="text-sm text-[var(--mist)]">
          {formatMatchDate(sheet.match_date)}
          {scoreReady ? ` · ${sheet.home_score}-${sheet.away_score}` : ""}
        </p>
        <p className="text-xs text-[var(--mist)]">
          {FORMAT_LABELS[sheet.match_format]} · {formation.name} ·{" "}
          {sheet.pitch_name?.trim() || VENUE_LABELS[sheet.venue]}
        </p>
      </header>

      <section className="surface-card space-y-3 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--mist)]">
          Titulaires ({starters.length})
        </h2>
        {starters.length === 0 ? (
          <p className="text-sm text-[var(--mist)]">Composition pas encore prête.</p>
        ) : (
          <ol className="space-y-1.5">
            {starters.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between gap-2 text-sm text-white"
              >
                <span>{playerLine(row.player!)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="surface-card space-y-3 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--mist)]">
          Remplaçants ({subs.length})
        </h2>
        {subs.length === 0 ? (
          <p className="text-sm text-[var(--mist)]">Aucun remplaçant.</p>
        ) : (
          <ul className="space-y-1.5">
            {subs.map((row) => (
              <li key={row.id} className="text-sm text-white/90">
                {playerLine(row.player!)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {sheet.match_instructions?.trim() ? (
        <section className="surface-card space-y-2 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--mist)]">
            Consignes
          </h2>
          <p className="whitespace-pre-wrap text-sm text-white/90">
            {sheet.match_instructions.trim()}
          </p>
        </section>
      ) : null}

      <section className="surface-card space-y-3 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--mist)]">
          Coups arrêtés
        </h2>
        {(["corner", "free_kick"] as const).map((kind) => {
          const plan = setPieces[kind];
          const fields = SET_PIECE_ROLE_FIELDS_BY_KIND[kind];
          return (
            <div key={kind} className="space-y-1">
              <p className="text-sm font-semibold text-[var(--turf-bright)]">
                {SET_PIECE_KIND_LABELS[kind]}
              </p>
              <ul className="space-y-0.5 text-sm text-white/85">
                {fields.map((field) => (
                  <li key={field.key}>
                    {field.label} :{" "}
                    {roleLabel((plan[field.key] as string | null) ?? null)}
                  </li>
                ))}
              </ul>
              {plan.note?.trim() ? (
                <p className="text-xs text-[var(--mist)]">{plan.note.trim()}</p>
              ) : null}
            </div>
          );
        })}
      </section>

      <p className="text-center text-[11px] text-[var(--mist)]">
        Propulsé par FootManager — pas besoin de compte
      </p>
    </div>
  );
}
