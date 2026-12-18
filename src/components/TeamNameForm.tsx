"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import { KitColorPicker } from "@/components/KitColorPicker";
import { DEFAULT_KIT_COLOR } from "@/lib/kit-colors";
import { supabase } from "@/lib/supabase/client";
import type { TeamProfile } from "@/lib/types";

const MAX_LOGO_BYTES = 400_000; // ~400 Ko

export function TeamNameForm() {
  const [name, setName] = useState("");
  const [coachName, setCoachName] = useState("");
  const [motto, setMotto] = useState("");
  const [kitColor, setKitColor] = useState(DEFAULT_KIT_COLOR);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("team_profile")
      .select("*")
      .eq("id", true)
      .single();

    if (err) setError(err.message);
    else {
      const profile = data as TeamProfile;
      setName(profile?.name ?? "");
      setCoachName(profile?.coach_name ?? "");
      setMotto(profile?.motto ?? "");
      setKitColor(profile?.kit_color ?? DEFAULT_KIT_COLOR);
      setLogoUrl(profile?.logo_url ?? null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleLogoFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choisis une image (PNG, JPG, WebP…).");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError("Logo trop lourd (max. 400 Ko). Compresse l’image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : null;
      setLogoUrl(result);
      setSaved(false);
      setError(null);
      // Met à jour tout de suite nav, accueil, footer…
      window.dispatchEvent(
        new CustomEvent("team-logo-updated", { detail: result }),
      );
    };
    reader.onerror = () => setError("Impossible de lire le fichier.");
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    const trimmedCoach = coachName.trim();
    const trimmedMotto = motto.trim();
    if (!trimmed) {
      setError("Le nom de l'équipe est requis.");
      return;
    }

    setSaving(true);
    setError(null);
    setSaved(false);

    const { error: err } = await supabase
      .from("team_profile")
      .update({
        name: trimmed,
        coach_name: trimmedCoach,
        motto: trimmedMotto,
        kit_color: kitColor,
        logo_url: logoUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);

    if (err) setError(err.message);
    else {
      setName(trimmed);
      setCoachName(trimmedCoach);
      setMotto(trimmedMotto);
      setSaved(true);
      window.dispatchEvent(
        new CustomEvent("team-name-updated", { detail: trimmed }),
      );
      window.dispatchEvent(
        new CustomEvent("coach-name-updated", { detail: trimmedCoach }),
      );
      window.dispatchEvent(
        new CustomEvent("team-motto-updated", { detail: trimmedMotto }),
      );
      window.dispatchEvent(
        new CustomEvent("team-logo-updated", { detail: logoUrl }),
      );
      window.dispatchEvent(
        new CustomEvent("team-kit-updated", { detail: kitColor }),
      );
    }
    setSaving(false);
  }

  if (loading) {
    return <p className="text-sm text-[var(--mist)]">Chargement…</p>;
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="panel flex flex-col gap-6 sm:gap-7"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <ClubLogo src={logoUrl} alt={name || "Logo du club"} size="lg" />
        <div className="min-w-0 flex-1 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Logo du club
          </span>
          <p className="text-sm text-[var(--mist)]">
            Ajoute le blason de ton équipe (PNG ou JPG, max. 400 Ko).
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) =>
                handleLogoFile(e.target.files?.[0] ?? null)
              }
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-white transition hover:bg-white/5"
            >
              Choisir une image
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={() => {
                  setLogoUrl(null);
                  setSaved(false);
                  if (fileRef.current) fileRef.current.value = "";
                  window.dispatchEvent(
                    new CustomEvent("team-logo-updated", { detail: null }),
                  );
                }}
                title="Retirer le logo"
                aria-label="Retirer le logo"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-red-500/30 text-red-200 transition hover:bg-red-500/10"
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
                  <path d="M3 6h18" />
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 sm:max-w-2xl sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Nom de mon équipe
          </span>
          <input
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
            placeholder="Ex. FC Paris"
            className="field"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
            Nom de l&apos;entraîneur
          </span>
          <input
            value={coachName}
            onChange={(e) => {
              setCoachName(e.target.value);
              setSaved(false);
            }}
            placeholder="Ex. Deschamps"
            className="field"
          />
        </label>
      </div>

      <label className="flex max-w-2xl flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
          Devise du club
        </span>
        <input
          value={motto}
          onChange={(e) => {
            setMotto(e.target.value);
            setSaved(false);
          }}
          placeholder="Ex. Plus qu'un club"
          maxLength={120}
          className="field"
        />
      </label>

      <KitColorPicker
        label="Couleur du maillot"
        value={kitColor}
        onChange={(value) => {
          setKitColor(value);
          setSaved(false);
          window.dispatchEvent(
            new CustomEvent("team-kit-updated", { detail: value }),
          );
        }}
      />

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="submit"
          disabled={saving}
          className="btn-primary w-full disabled:opacity-60 sm:w-auto"
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
        {error && <p className="text-sm text-red-200">{error}</p>}
        {saved && !error && (
          <p className="text-sm text-[var(--turf-bright)]">
            Profil enregistré.
          </p>
        )}
      </div>
    </form>
  );
}
