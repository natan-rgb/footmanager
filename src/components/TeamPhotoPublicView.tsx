"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamName } from "@/lib/team";

type SharedPhoto = {
  title: string;
  caption: string;
  image_data: string;
  created_at: string;
};

type Props = {
  token: string;
};

export function TeamPhotoPublicView({ token }: Props) {
  const [photo, setPhoto] = useState<SharedPhoto | null>(null);
  const [teamName, setTeamName] = useState("Équipe");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [photoRes, club] = await Promise.all([
      supabase
        .from("team_photos")
        .select("title, caption, image_data, created_at")
        .eq("share_token", token)
        .maybeSingle(),
      fetchTeamName(),
    ]);

    setTeamName(club);

    if (photoRes.error) {
      setError(photoRes.error.message);
      setPhoto(null);
      setLoading(false);
      return;
    }
    if (!photoRes.data) {
      setError("Lien invalide ou expiré.");
      setPhoto(null);
      setLoading(false);
      return;
    }

    setPhoto(photoRes.data as SharedPhoto);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement…</p>;
  }

  if (error || !photo) {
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

  const dateLabel = new Date(photo.created_at).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="mx-auto max-w-lg space-y-4 py-2 sm:py-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--mist)]">
          {teamName}
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white sm:text-4xl">
          {photo.title || "Photo d’équipe"}
        </h1>
        <p className="text-sm text-[var(--mist)]">
          Photo partagée par le staff — {dateLabel}
        </p>
      </header>

      <section className="surface-card overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.image_data}
          alt={photo.title || "Photo d’équipe"}
          className="w-full object-contain bg-black/30"
        />
        {photo.caption?.trim() ? (
          <p className="border-t border-[var(--line)] px-4 py-3 text-sm text-[var(--mist)]">
            {photo.caption.trim()}
          </p>
        ) : null}
      </section>
    </div>
  );
}
