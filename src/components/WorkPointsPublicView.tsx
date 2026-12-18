"use client";

import { useCallback, useEffect, useState } from "react";
import { playerDisplayName } from "@/lib/player-profile";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamName } from "@/lib/team";
import { POSITION_LABELS, type Player } from "@/lib/types";
import { parseWorkPointLines } from "@/lib/work-points-share";

type Props = {
  token: string;
};

export function WorkPointsPublicView({ token }: Props) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [teamName, setTeamName] = useState("Équipe");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [playerRes, club] = await Promise.all([
      supabase
        .from("players")
        .select(
          "id, name, first_name, last_name, jersey_number, position, work_points, share_token",
        )
        .eq("share_token", token)
        .maybeSingle(),
      fetchTeamName(),
    ]);

    setTeamName(club);

    if (playerRes.error) {
      setError(playerRes.error.message);
      setPlayer(null);
      setLoading(false);
      return;
    }
    if (!playerRes.data) {
      setError("Lien invalide ou expiré.");
      setPlayer(null);
      setLoading(false);
      return;
    }

    setPlayer(playerRes.data as Player);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement…</p>;
  }

  if (error || !player) {
    return (
      <div className="mx-auto max-w-lg space-y-3 py-10 text-center">
        <p className="font-[family-name:var(--font-display)] text-2xl text-white">
          Lien introuvable
        </p>
        <p className="text-sm text-[var(--mist)]">
          {error ?? "Cette page n’existe pas."}
        </p>
      </div>
    );
  }

  const lines = parseWorkPointLines(player.work_points ?? "");
  const name = playerDisplayName(player);

  return (
    <div className="mx-auto max-w-lg space-y-4 py-2 sm:py-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--mist)]">
          {teamName}
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white sm:text-4xl">
          Axes de progrès
        </h1>
        <p className="text-sm text-[var(--mist)]">
          Page partagée par le staff — lecture seule
        </p>
      </header>

      <section className="surface-card flex items-center gap-3 p-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-2xl text-[var(--turf-bright)]">
          {player.jersey_number}
        </span>
        <div className="min-w-0">
          <p className="truncate font-[family-name:var(--font-display)] text-xl uppercase tracking-wide text-white">
            {name}
          </p>
          <p className="text-sm text-[var(--mist)]">
            {POSITION_LABELS[player.position] ?? player.position}
          </p>
        </div>
      </section>

      <section className="surface-card space-y-3 p-4">
        <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
          Points à travailler
        </p>
        {lines.length === 0 ? (
          <p className="text-sm text-[var(--mist)]">
            Aucun axe noté pour le moment.
          </p>
        ) : (
          <ol className="space-y-2.5">
            {lines.map((line, index) => (
              <li
                key={`${index}-${line.slice(0, 24)}`}
                className="flex gap-3 rounded-xl border border-[var(--line)] bg-black/20 px-3 py-3"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--turf)]/25 text-sm font-bold text-[var(--turf-bright)]">
                  {index + 1}
                </span>
                <p className="pt-1 text-sm leading-snug text-white sm:text-base">
                  {line}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="px-1 text-center text-xs text-[var(--mist)]">
        Travaille à l’entraînement · Merci pour votre soutien
      </p>
    </div>
  );
}
