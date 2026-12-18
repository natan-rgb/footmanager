"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type ShareNote = {
  title: string;
  body: string;
  created_at: string;
};

type Props = {
  token: string;
};

export function ShareNotePublicView({ token }: Props) {
  const [note, setNote] = useState<ShareNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("share_notes")
      .select("title, body, created_at")
      .eq("share_token", token)
      .maybeSingle();

    if (err) {
      setError(err.message);
      setNote(null);
    } else if (!data) {
      setError("Lien invalide ou expiré.");
      setNote(null);
    } else {
      setNote(data as ShareNote);
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement…</p>;
  }

  if (error || !note) {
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

  return (
    <div className="mx-auto max-w-lg space-y-4 py-2 sm:py-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--mist)]">
          FootManager
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white sm:text-4xl">
          {note.title || "Partage"}
        </h1>
        <p className="text-sm text-[var(--mist)]">
          Page partagée par le staff — lecture seule
        </p>
      </header>

      <section className="surface-card space-y-3 p-4">
        {note.body.split(/\n/).map((line, i) => (
          <p
            key={`${i}-${line.slice(0, 12)}`}
            className="text-sm leading-relaxed text-white/90 sm:text-base"
          >
            {line || "\u00A0"}
          </p>
        ))}
      </section>
    </div>
  );
}
