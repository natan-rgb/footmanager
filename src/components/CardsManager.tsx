"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CardIcon } from "@/components/CardIcon";
import { toastInfo } from "@/lib/toast";
import { supabase } from "@/lib/supabase/client";
import { removePlayersFromTypicalLineups } from "@/lib/typical-lineup";
import { type Player } from "@/lib/types";

export function CardsManager() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const loadPlayers = useCallback(async () => {
    setError(null);
    const { data, error: err } = await supabase
      .from("players")
      .select("*")
      .order("name", { ascending: true });

    if (err) {
      setError(err.message);
      setPlayers([]);
    } else {
      setPlayers((data as Player[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPlayers();
  }, [loadPlayers]);

  const filtered = useMemo(() => {
    function normalizeName(value: string) {
      return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // accents
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "") // ponctuation, tirets, apostrophes…
        .replace(/\s+/g, " ")
        .trim();
    }

    const q = normalizeName(query);
    const sorted = [...players].sort((a, b) => {
      const aCards =
        (a.yellow_cards ?? 0) + (a.suspension_remaining_matches ?? 0);
      const bCards =
        (b.yellow_cards ?? 0) + (b.suspension_remaining_matches ?? 0);
      if (bCards !== aCards) return bCards - aCards;
      return a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
    });

    if (!q) return sorted;

    // Le prénom / début du nom doit commencer par ce qui est tapé (sans ponctuation)
    return sorted.filter((p) => normalizeName(p.name).startsWith(q));
  }, [players, query]);

  async function updateYellow(player: Player, delta: number) {
    const next = Math.max(0, Math.min(99, (player.yellow_cards ?? 0) + delta));
    if (next === (player.yellow_cards ?? 0)) return;

    setSavingId(player.id);
    setError(null);
    const { error: err } = await supabase
      .from("players")
      .update({
        yellow_cards: next,
        updated_at: new Date().toISOString(),
      })
      .eq("id", player.id);

    if (err) setError(err.message);
    else await loadPlayers();
    setSavingId(null);
  }

  async function updateRed(player: Player, delta: number) {
    const prev = player.suspension_remaining_matches ?? 0;
    // Un carton rouge = 1 match de suspension (le + ajoute 1 match)
    const next = Math.max(0, Math.min(5, prev + delta));
    if (next === prev) return;

    setSavingId(player.id);
    setError(null);
    const { error: err } = await supabase
      .from("players")
      .update({
        suspension_remaining_matches: next,
        updated_at: new Date().toISOString(),
      })
      .eq("id", player.id);

    if (err) {
      setError(err.message);
      setSavingId(null);
      return;
    }

    if (prev === 0 && next > 0) {
      const { removedCount } = await removePlayersFromTypicalLineups([
        player.id,
      ]);
      if (removedCount > 0) {
        toastInfo(
          `${player.name} retiré de l’onze type (carton rouge) — 1 joueur en moins. Suspension : 1 match.`,
        );
      } else {
        toastInfo(
          `${player.name} suspendu 1 match (carton rouge) — indisponible sur la feuille.`,
        );
      }
    }

    await loadPlayers();
    setSavingId(null);
  }

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement des cartons…</p>;
  }

  return (
    <section className="space-y-6">
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {players.length === 0 ? (
        <p className="text-sm text-[var(--mist)]">
          Aucun joueur dans l&apos;effectif.
        </p>
      ) : (
        <>
          <label className="flex max-w-xl flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
              Filtrer par nom
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tape le nom du joueur…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="field"
            />
          </label>

          {filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-10 text-center text-sm text-[var(--mist)]">
              Aucun joueur ne correspond à « {query.trim()} ».
            </p>
          ) : (
            <ul className="grid gap-4 sm:gap-4 md:grid-cols-2">
              {filtered.map((player) => {
                const yellows = player.yellow_cards ?? 0;
                const reds = player.suspension_remaining_matches ?? 0;
                const busy = savingId === player.id;
                return (
                  <li
                    key={player.id}
                    className="surface-card space-y-4 p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:space-y-0 sm:p-5"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-lg text-[var(--turf-bright)] sm:h-10 sm:w-10 sm:text-base">
                        {player.jersey_number}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-white sm:text-[15px]">
                          {player.name}
                        </p>
                        <p className="mt-0.5 text-sm text-[var(--mist)]">
                          N°{player.jersey_number}
                          {reds > 0
                            ? ` · Suspendu ${reds} match${reds > 1 ? "s" : ""}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-4">
                      <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/25 px-3.5 py-3 sm:justify-start sm:gap-3 sm:bg-transparent sm:p-0">
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-yellow-300">
                          <CardIcon color="yellow" className="h-4 w-3" />
                          Jaune
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy || yellows <= 0}
                            onClick={() => void updateYellow(player, -1)}
                            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--line)] text-xl font-bold text-[var(--mist)] transition active:bg-white/10 disabled:opacity-30 sm:h-9 sm:w-9 sm:rounded-lg sm:text-sm sm:hover:bg-white/10 sm:hover:text-white"
                            aria-label={`Retirer un jaune à ${player.name}`}
                          >
                            −
                          </button>
                          <span className="min-w-[2.5rem] text-center font-[family-name:var(--font-display)] text-2xl text-yellow-300 sm:min-w-[2rem] sm:text-lg">
                            {yellows}
                          </span>
                          <button
                            type="button"
                            disabled={busy || yellows >= 99}
                            onClick={() => void updateYellow(player, 1)}
                            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-yellow-400/40 text-xl font-bold text-yellow-300 transition active:bg-yellow-500/20 disabled:opacity-30 sm:h-9 sm:w-9 sm:rounded-lg sm:text-sm sm:hover:bg-yellow-500/20"
                            aria-label={`Ajouter un jaune à ${player.name}`}
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/25 px-3.5 py-3 sm:justify-start sm:gap-3 sm:bg-transparent sm:p-0">
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-300">
                          <CardIcon color="red" className="h-4 w-3" />
                          Rouge
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy || reds <= 0}
                            onClick={() => void updateRed(player, -1)}
                            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--line)] text-xl font-bold text-[var(--mist)] transition active:bg-white/10 disabled:opacity-30 sm:h-9 sm:w-9 sm:rounded-lg sm:text-sm sm:hover:bg-white/10 sm:hover:text-white"
                            aria-label={`Retirer une suspension à ${player.name}`}
                          >
                            −
                          </button>
                          <span className="min-w-[2.5rem] text-center font-[family-name:var(--font-display)] text-2xl text-red-300 sm:min-w-[2rem] sm:text-lg">
                            {reds}
                          </span>
                          <button
                            type="button"
                            disabled={busy || reds >= 5}
                            onClick={() => void updateRed(player, 1)}
                            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-red-400/40 text-xl font-bold text-red-300 transition active:bg-red-500/20 disabled:opacity-30 sm:h-9 sm:w-9 sm:rounded-lg sm:text-sm sm:hover:bg-red-500/20"
                            aria-label={`Ajouter une suspension à ${player.name}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-xs text-[var(--mist)]">
            Rouge : 1 = suspendu le prochain match. Le joueur disparaît de la
            feuille et de l’onze type tant qu’il est suspendu.
          </p>
        </>
      )}
    </section>
  );
}
