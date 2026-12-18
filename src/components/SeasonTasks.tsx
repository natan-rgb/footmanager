"use client";

import { useCallback, useEffect, useState } from "react";
import { isLinkedObjective } from "@/lib/season-objectives";
import { sharePreferWhatsApp, shareResultMessage } from "@/lib/share";
import { toastError, toastInfo, toastSuccess } from "@/lib/toast";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamProfile } from "@/lib/team";
import type { SeasonObjective } from "@/lib/types";

export function SeasonTasks() {
  const [items, setItems] = useState<SeasonObjective[]>([]);
  const [teamName, setTeamName] = useState("Mon équipe");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const load = useCallback(async () => {
    setError(null);
    const [profile, { data, error: err }] = await Promise.all([
      fetchTeamProfile(),
      supabase
        .from("season_objectives")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    setTeamName(profile.name);
    const raw = (data as SeasonObjective[]) ?? [];

    const linkedIds = raw.filter((o) => isLinkedObjective(o)).map((o) => o.id);
    if (linkedIds.length > 0) {
      await supabase.from("season_objectives").delete().in("id", linkedIds);
    }

    if (err) setError(err.message);
    setItems(raw.filter((o) => !isLinkedObjective(o)));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const doneCount = items.filter((o) => o.done).length;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;

    setSaving(true);
    setError(null);

    const nextOrder =
      items.length === 0
        ? 0
        : Math.max(...items.map((o) => o.sort_order)) + 1;

    const { data, error: insertErr } = await supabase
      .from("season_objectives")
      .insert({
        title,
        sort_order: nextOrder,
        metric: null,
        target: null,
        player_id: null,
        done: false,
      })
      .select()
      .single();

    if (insertErr) setError(insertErr.message);
    else if (data) {
      setItems((prev) => [...prev, data as SeasonObjective]);
      setDraft("");
    }
    setSaving(false);
  }

  async function toggleDone(item: SeasonObjective) {
    const next = !item.done;
    setItems((prev) =>
      prev.map((o) => (o.id === item.id ? { ...o, done: next } : o)),
    );

    const { error: err } = await supabase
      .from("season_objectives")
      .update({ done: next, updated_at: new Date().toISOString() })
      .eq("id", item.id);

    if (err) {
      setError(err.message);
      setItems((prev) =>
        prev.map((o) => (o.id === item.id ? { ...o, done: item.done } : o)),
      );
    }
  }

  async function saveEdit(id: string) {
    const title = editText.trim();
    if (!title) {
      setError("L’objectif ne peut pas être vide.");
      return;
    }

    setSaving(true);
    setError(null);

    const { error: err } = await supabase
      .from("season_objectives")
      .update({ title, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (err) setError(err.message);
    else {
      setItems((prev) =>
        prev.map((o) => (o.id === id ? { ...o, title } : o)),
      );
      setEditingId(null);
      setEditText("");
    }
    setSaving(false);
  }

  async function remove(id: string) {
    const prev = items;
    setItems((list) => list.filter((o) => o.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setEditText("");
    }

    const { error: err } = await supabase
      .from("season_objectives")
      .delete()
      .eq("id", id);

    if (err) {
      setError(err.message);
      setItems(prev);
    }
  }

  function buildShareText() {
    return [
      `Objectifs de saison — ${teamName}`,
      `${doneCount} / ${items.length} atteint${doneCount > 1 ? "s" : ""}`,
      "",
      ...items.map((o) => `${o.done ? "✅" : "⬜"} ${o.title}`),
      "",
      "Partagé depuis FootManager",
    ].join("\n");
  }

  async function handleShare() {
    if (items.length === 0) {
      toastInfo("Aucun objectif à partager.");
      return;
    }
    setError(null);
    const result = await sharePreferWhatsApp({
      title: `Objectifs — ${teamName}`,
      text: buildShareText(),
    });
    if (result === "unavailable") {
      setError("Partage indisponible sur cet appareil.");
      toastError("Partage indisponible sur cet appareil.");
      return;
    }
    const message = shareResultMessage(result);
    if (message) toastSuccess(message);
  }

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement des objectifs…</p>;
  }

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => void handleAdd(e)} className="panel space-y-3">
        <label className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Nouvel objectif
          </span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ex. Finir dans le top 3…"
            autoComplete="off"
            className="field"
          />
        </label>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="submit"
            disabled={saving || !draft.trim()}
            className="btn-primary w-full disabled:opacity-50 sm:w-auto"
          >
            {saving ? "Ajout…" : "Ajouter l’objectif"}
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={items.length === 0}
            className="tap-scale inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--turf-bright)]/50 px-4 py-2.5 text-sm font-semibold text-[var(--turf-bright)] transition hover:bg-[var(--turf)]/20 disabled:opacity-40 sm:w-auto"
          >
            Partager
          </button>
        </div>
      </form>

      {error ? (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center text-[var(--mist)]">
          Aucun objectif pour l’instant. Ajoute le premier ci-dessus.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-[var(--mist)]">
            {doneCount} / {items.length} atteint
            {doneCount > 1 ? "s" : ""}
          </p>
          <ul className="space-y-2.5">
            {items.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <li
                  key={item.id}
                  className={`surface-card p-4 ${
                    item.done
                      ? "border-[var(--turf-bright)]/25 bg-[var(--turf)]/10"
                      : ""
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <input
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="field"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void saveEdit(item.id);
                          }
                          if (e.key === "Escape") {
                            setEditingId(null);
                            setEditText("");
                          }
                        }}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void saveEdit(item.id)}
                          className="btn-primary disabled:opacity-50"
                        >
                          Enregistrer
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditText("");
                          }}
                          className="btn-ghost"
                        >
                          Annuler
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleDone(item)}
                        aria-pressed={item.done}
                        aria-label={
                          item.done
                            ? `Marquer « ${item.title} » comme non atteint`
                            : `Marquer « ${item.title} » comme atteint`
                        }
                        className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                          item.done
                            ? "border-[var(--turf-bright)] bg-[var(--turf-bright)] text-[var(--ink)]"
                            : "border-[var(--line-strong)] text-transparent hover:border-[var(--turf-bright)]/50"
                        }`}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5"
                          aria-hidden
                        >
                          <path d="M5 12l5 5L20 7" />
                        </svg>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[0.95rem] leading-snug ${
                            item.done
                              ? "text-[var(--mist)] line-through"
                              : "font-medium text-white"
                          }`}
                        >
                          {item.title}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditText(item.title);
                            }}
                            className="text-xs font-semibold text-[var(--mist)] transition hover:text-white"
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={() => void remove(item.id)}
                            className="text-xs font-semibold text-red-300/80 transition hover:text-red-200"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
