"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchOpponentMemory,
  fetchOpponentPastMatches,
  OPPONENT_STYLE_TAGS,
  styleTagLabel,
  upsertOpponentMemory,
  type OpponentMemory,
  type OpponentPastMatch,
} from "@/lib/opponent-memory";
import { toastSuccess } from "@/lib/toast";

type Props = {
  opponentName: string;
  /** Compact = rappel lecture seule */
  mode?: "edit" | "compact";
  /** Branche le sauvetage auto des infos de feuille */
  registerSave?: (save: () => Promise<string | null>) => void;
};

export function OpponentMemoryPanel({
  opponentName,
  mode = "edit",
  registerSave,
}: Props) {
  const [memory, setMemory] = useState<OpponentMemory | null>(null);
  const [past, setPast] = useState<OpponentPastMatch[]>([]);
  const [notes, setNotes] = useState("");
  const [strengths, setStrengths] = useState("");
  const [weaknesses, setWeaknesses] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef({ notes: "", strengths: "", weaknesses: "", tags: [] as string[] });

  const name = opponentName.trim();

  draftRef.current = { notes, strengths, weaknesses, tags };

  const load = useCallback(async () => {
    if (!name) {
      setMemory(null);
      setPast([]);
      setNotes("");
      setStrengths("");
      setWeaknesses("");
      setTags([]);
      return;
    }
    setLoading(true);
    setError(null);
    const [{ memory: mem, error: memErr }, { matches, error: pastErr }] =
      await Promise.all([
        fetchOpponentMemory(name),
        fetchOpponentPastMatches(name),
      ]);
    if (memErr || pastErr) setError(memErr ?? pastErr);
    setMemory(mem);
    setPast(matches);
    setNotes(mem?.notes ?? "");
    setStrengths(mem?.strengths ?? "");
    setWeaknesses(mem?.weaknesses ?? "");
    setTags(mem?.style_tags ?? []);
    setLoading(false);
  }, [name]);

  useEffect(() => {
    void load();
  }, [load]);

  const persist = useCallback(async (): Promise<string | null> => {
    if (!name) return null;
    const draft = draftRef.current;
    const { memory: saved, error: err } = await upsertOpponentMemory({
      opponentName: name,
      notes: draft.notes,
      strengths: draft.strengths,
      weaknesses: draft.weaknesses,
      style_tags: draft.tags,
    });
    if (err) return err;
    setMemory(saved);
    return null;
  }, [name]);

  useEffect(() => {
    if (!registerSave) return;
    registerSave(persist);
  }, [registerSave, persist]);

  async function handleSave() {
    if (!name) {
      setError("Indique d’abord le nom de l’adversaire ci-dessus.");
      return;
    }
    setSaving(true);
    setError(null);
    const err = await persist();
    if (err) setError(err);
    else toastSuccess("Mémoire adversaire enregistrée.");
    setSaving(false);
  }

  async function toggleTag(id: string) {
    const next = tags.includes(id)
      ? tags.filter((t) => t !== id)
      : [...tags, id];
    setTags(next);
    draftRef.current = { ...draftRef.current, tags: next };
    if (!name) return;
    // Sauve tout de suite le tag pour que le rappel marche
    setSaving(true);
    setError(null);
    const err = await upsertOpponentMemory({
      opponentName: name,
      notes: draftRef.current.notes,
      strengths: draftRef.current.strengths,
      weaknesses: draftRef.current.weaknesses,
      style_tags: next,
    }).then((r) => {
      if (r.error) return r.error;
      setMemory(r.memory);
      return null;
    });
    if (err) setError(err);
    else toastSuccess("Tag enregistré.");
    setSaving(false);
  }

  if (!name) {
    if (mode === "compact") return null;
    return (
      <section className="surface-card border border-amber-400/25 p-4 sm:p-5">
        <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
          Mémoire adversaire
        </p>
        <p className="mt-1 text-sm text-amber-50/90">
          Tape le nom de l’adversaire dans le champ « Adversaire » plus haut
          pour activer la mémoire vivante.
        </p>
      </section>
    );
  }

  if (mode === "compact") {
    if (loading) return null;
    const hasContent =
      memory &&
      (memory.notes.trim() ||
        memory.strengths.trim() ||
        memory.weaknesses.trim() ||
        (memory.style_tags?.length ?? 0) > 0);
    if (!hasContent && past.length === 0) {
      return (
        <section className="rounded-2xl border border-dashed border-amber-400/35 bg-amber-500/5 px-3.5 py-3 sm:px-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-100">
            Mémoire · vs {name}
          </p>
          <p className="mt-1.5 text-sm text-amber-50/90">
            Pas encore de notes. Va dans l’onglet{" "}
            <span className="font-semibold text-white">Infos</span> pour
            enregistrer le style / les faiblesses de cet adversaire.
          </p>
        </section>
      );
    }

    return (
      <section className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-3 sm:px-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-100">
          Mémoire · vs {name}
        </p>
        {memory?.style_tags?.length ? (
          <p className="mt-1.5 text-sm text-white">
            {memory.style_tags.map(styleTagLabel).join(" · ")}
          </p>
        ) : null}
        {memory?.weaknesses.trim() ? (
          <p className="mt-1 text-sm text-amber-50">
            Faiblesse : {memory.weaknesses.trim()}
          </p>
        ) : null}
        {memory?.strengths.trim() ? (
          <p className="mt-1 text-sm text-[var(--mist)]">
            Force : {memory.strengths.trim()}
          </p>
        ) : null}
        {memory?.notes.trim() ? (
          <p className="mt-1 text-sm text-white/90">{memory.notes.trim()}</p>
        ) : null}
        {past.length > 0 ? (
          <p className="mt-2 text-xs text-[var(--mist)]">
            Historique :{" "}
            {past
              .slice(0, 3)
              .map((m) => {
                const mark =
                  m.result === "win" ? "V" : m.result === "loss" ? "D" : "N";
                return `${mark} ${m.home_score}-${m.away_score}`;
              })
              .join(" · ")}
            {past.length > 3 ? "…" : ""}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="surface-card space-y-4 border border-amber-400/30 p-4 sm:p-5">
      <div>
        <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white sm:text-xl">
          Mémoire · vs {name}
        </p>
        <p className="text-xs text-[var(--mist)] sm:text-sm">
          Style, forces, faiblesses — enregistré avec les infos du match, ou
          tout de suite via le bouton ci-dessous.
        </p>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-[var(--mist)]">Chargement…</p>
      ) : (
        <>
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
              Style de jeu
            </p>
            <div className="flex flex-wrap gap-2">
              {OPPONENT_STYLE_TAGS.map((tag) => {
                const on = tags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    disabled={saving}
                    onClick={() => void toggleTag(tag.id)}
                    className={`tap-scale min-h-10 rounded-xl px-3 text-xs font-semibold disabled:opacity-50 ${
                      on
                        ? "bg-[var(--turf-bright)] text-[var(--ink)]"
                        : "border border-[var(--line)] text-white"
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                Points forts
              </span>
              <textarea
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                onBlur={() => void persist()}
                rows={2}
                placeholder="Ex. forts sur les centres…"
                className="field min-h-[4.5rem] resize-y !px-3 !py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                Faiblesses
              </span>
              <textarea
                value={weaknesses}
                onChange={(e) => setWeaknesses(e.target.value)}
                onBlur={() => void persist()}
                rows={2}
                placeholder="Ex. faibles sur corners…"
                className="field min-h-[4.5rem] resize-y !px-3 !py-2 text-sm"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
              Notes libres
            </span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => void persist()}
              rows={3}
              placeholder="Ex. ils pressent haut dès la 1re minute…"
              className="field min-h-[5.5rem] resize-y !px-3 !py-2 text-sm"
            />
          </label>

          {past.length > 0 ? (
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                Face-à-face ({past.length})
              </p>
              <ul className="flex flex-wrap gap-2">
                {past.slice(0, 6).map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/matchs/${m.id}`}
                      className={`tap-scale inline-flex min-h-10 items-center rounded-xl border px-3 text-xs font-semibold ${
                        m.result === "win"
                          ? "border-[var(--turf-bright)]/40 text-[var(--turf-bright)]"
                          : m.result === "loss"
                            ? "border-red-400/40 text-red-200"
                            : "border-[var(--line)] text-[var(--mist)]"
                      }`}
                    >
                      {m.home_score}-{m.away_score}
                      {m.match_date
                        ? ` · ${new Date(`${m.match_date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`
                        : ""}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="tap-scale btn-primary min-h-12 w-full disabled:opacity-40 sm:w-auto"
          >
            {saving ? "Enregistrement…" : "Sauver la mémoire"}
          </button>
        </>
      )}
    </section>
  );
}
