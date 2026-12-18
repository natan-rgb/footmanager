"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { publishTeamPhotoShare } from "@/lib/club-share-storage";
import { compressImageFile } from "@/lib/compress-image";
import { albumSlotLabel, type AlbumSlot } from "@/lib/match-album";
import {
  buildPhotoShareUrl,
  buildPhotoWhatsAppHref,
} from "@/lib/photo-share";
import { canUseHostedSharePages } from "@/lib/public-share-url";
import { openWhatsApp } from "@/lib/share";
import { toastInfo, toastSuccess } from "@/lib/toast";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamName } from "@/lib/team";

const MAX_SOURCE_BYTES = 8_000_000;
const MAX_PHOTO_BYTES = 800_000;

export type TeamPhoto = {
  id: string;
  title: string;
  caption: string;
  image_data: string;
  share_token: string;
  is_home_bg: boolean;
  match_sheet_id: string | null;
  album_slot: AlbumSlot;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type MatchOption = {
  id: string;
  label: string;
};

export function TeamPhotosManager() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<TeamPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [titleDrafts, setTitleDrafts] = useState<Record<string, string>>({});
  const [lightbox, setLightbox] = useState<TeamPhoto | null>(null);
  const [shareUrls, setShareUrls] = useState<Record<string, string>>({});
  const [matches, setMatches] = useState<MatchOption[]>([]);
  const [draftMatchId, setDraftMatchId] = useState("");
  const [draftSlot, setDraftSlot] = useState<AlbumSlot>("after");
  const [filterMatchId, setFilterMatchId] = useState("");

  const publishPhotoLink = useCallback(async (photo: TeamPhoto) => {
    if (!photo.share_token || !photo.image_data) return null;
    const published = await publishTeamPhotoShare({
      shareToken: photo.share_token,
      imageData: photo.image_data,
    });
    if ("error" in published) {
      setError(published.error);
      return null;
    }
    setShareUrls((prev) => ({ ...prev, [photo.id]: published.url }));
    return published.url;
  }, []);

  const load = useCallback(async () => {
    setError(null);
    const [photosRes, matchesRes, club] = await Promise.all([
      supabase
        .from("team_photos")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("match_sheets")
        .select("id, title, opponent, match_date")
        .order("match_date", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false }),
      fetchTeamName(),
    ]);

    if (photosRes.error) {
      setError(photosRes.error.message);
      setPhotos([]);
    } else {
      const rows = (photosRes.data as TeamPhoto[]) ?? [];
      setPhotos(rows);
      const drafts: Record<string, string> = {};
      for (const row of rows) drafts[row.id] = row.title;
      setTitleDrafts(drafts);
      if (!canUseHostedSharePages()) {
        void Promise.all(rows.map((row) => publishPhotoLink(row)));
      }
    }

    if (!matchesRes.error && matchesRes.data) {
      setMatches(
        matchesRes.data.map((m) => ({
          id: m.id as string,
          label: m.opponent
            ? `${club} vs ${m.opponent}`
            : (m.title as string) || "Match",
        })),
      );
    }
    setLoading(false);
  }, [publishPhotoLink]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleFilePick(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choisis une image (PNG, JPG…).");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setError("Photo trop lourde (max. 8 Mo avant compression).");
      return;
    }

    setError(null);
    try {
      const imageData = await compressImageFile(file, {
        maxBytes: MAX_PHOTO_BYTES,
      });
      setDraftImage(imageData);
      setDraftName(file.name);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 60));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible de lire le fichier.",
      );
    }
  }

  function clearDraft() {
    setDraftImage(null);
    setDraftName(null);
    setTitle("");
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleSaveNew() {
    if (!draftImage) {
      setError("Choisis d’abord une photo.");
      return;
    }

    setSaving(true);
    setError(null);

    const nextOrder =
      photos.length === 0
        ? 0
        : Math.max(...photos.map((p) => p.sort_order)) + 1;

    const { error: err } = await supabase.from("team_photos").insert({
      title: title.trim() || "Photo d’équipe",
      caption: "",
      image_data: draftImage,
      sort_order: nextOrder,
      match_sheet_id: draftMatchId || null,
      album_slot: draftMatchId ? draftSlot : "after",
      updated_at: new Date().toISOString(),
    });

    if (err) {
      setError(err.message);
    } else {
      clearDraft();
      setDraftMatchId("");
      setDraftSlot("after");
      toastSuccess(
        draftMatchId
          ? "Photo enregistrée dans l’album du match."
          : "Photo enregistrée.",
      );
      await load();
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm("Supprimer cette photo ?")) return;
    setError(null);
    const { error: err } = await supabase
      .from("team_photos")
      .delete()
      .eq("id", id);
    if (err) setError(err.message);
    else {
      toastInfo("Photo supprimée.");
      if (lightbox?.id === id) setLightbox(null);
      await load();
    }
  }

  async function handleSaveTitle(photo: TeamPhoto) {
    const trimmed = (titleDrafts[photo.id] ?? photo.title).trim();
    if (!trimmed) {
      setError("Le titre ne peut pas être vide.");
      return;
    }
    if (trimmed === photo.title) return;

    setSaving(true);
    setError(null);
    const { error: err } = await supabase
      .from("team_photos")
      .update({
        title: trimmed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", photo.id);

    if (err) setError(err.message);
    else {
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, title: trimmed } : p)),
      );
      toastSuccess("Titre enregistré.");
    }
    setSaving(false);
  }

  async function ensureShareToken(photo: TeamPhoto): Promise<string | null> {
    if (photo.share_token) return photo.share_token;
    const token =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const { data, error: err } = await supabase
      .from("team_photos")
      .update({ share_token: token, updated_at: new Date().toISOString() })
      .eq("id", photo.id)
      .select("share_token")
      .maybeSingle();
    if (err) {
      setError(err.message);
      return null;
    }
    const next = (data?.share_token as string) || token;
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, share_token: next } : p)),
    );
    if (lightbox?.id === photo.id) {
      setLightbox((prev) => (prev ? { ...prev, share_token: next } : prev));
    }
    return next;
  }

  function photoShareUrl(photo: TeamPhoto): string | null {
    if (canUseHostedSharePages() && photo.share_token) {
      return buildPhotoShareUrl(photo.share_token);
    }
    return shareUrls[photo.id] ?? null;
  }

  function photoWhatsAppHref(photo: TeamPhoto): string | undefined {
    const url = photoShareUrl(photo);
    return url ? buildPhotoWhatsAppHref(url) : undefined;
  }

  async function handleWhatsAppShare(photo: TeamPhoto) {
    setError(null);
    const token = (await ensureShareToken(photo)) ?? photo.share_token;
    if (!token) {
      setError("Lien pas encore prêt.");
      return;
    }
    let url: string | undefined = shareUrls[photo.id];
    if (!url) {
      const published = await publishPhotoLink({
        ...photo,
        share_token: token,
      });
      url = published ?? undefined;
    }
    if (!url) {
      setError("Impossible de publier la photo pour le partage.");
      return;
    }
    toastInfo("WhatsApp ouvert avec le lien de la photo.");
    openWhatsApp(url);
  }

  function onWhatsAppShareClick(
    e: MouseEvent<HTMLAnchorElement>,
    photo: TeamPhoto,
    href: string,
  ) {
    toastInfo("WhatsApp ouvert avec le lien de la photo.");
    if (/android/i.test(navigator.userAgent || "")) {
      e.preventDefault();
      window.location.href = href;
    }
    // Si le fichier n’était pas prêt, on publie en secours
    if (!shareUrls[photo.id]) void publishPhotoLink(photo);
  }

  const matchLabelById = Object.fromEntries(
    matches.map((m) => [m.id, m.label]),
  );
  const visiblePhotos = filterMatchId
    ? photos.filter((p) => p.match_sheet_id === filterMatchId)
    : photos;

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement des photos…</p>;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {matches.length > 0 && (
        <label className="mx-auto flex w-full max-w-2xl flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
            Filtrer par match
          </span>
          <select
            value={filterMatchId}
            onChange={(e) => setFilterMatchId(e.target.value)}
            className="field !min-h-11"
          >
            <option value="">Toutes les photos</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <section className="surface-card mx-auto w-full max-w-2xl space-y-3 p-4 sm:p-5">
        <div>
          <p className="font-[family-name:var(--font-display)] text-lg tracking-wide text-white">
            Ajouter une photo
          </p>
          <p className="text-xs text-[var(--mist)]">
            1) Photo · 2) Titre · 3) Match (optionnel) · 4) Enregistrer
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleFilePick(e.target.files?.[0] ?? null);
          }}
        />

        <button
          type="button"
          disabled={saving}
          onClick={() => fileRef.current?.click()}
          className="tap-scale min-h-12 w-full rounded-xl border border-[var(--line)] text-sm font-semibold text-white disabled:opacity-40 sm:w-auto sm:px-5"
        >
          {draftImage ? "Changer de photo" : "Choisir une photo"}
        </button>

        {draftImage && (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={draftImage}
              alt="Aperçu"
              className="max-h-56 w-full rounded-xl border border-[var(--line)] object-contain bg-black/30"
            />
            {draftName && (
              <p className="truncate text-[11px] text-[var(--mist)]">
                {draftName}
              </p>
            )}
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
            Titre (optionnel)
          </span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. Tournoi décembre"
            className="field !min-h-11"
          />
        </label>

        {matches.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                Lier à un match
              </span>
              <select
                value={draftMatchId}
                onChange={(e) => setDraftMatchId(e.target.value)}
                className="field !min-h-11"
              >
                <option value="">Aucun</option>
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            {draftMatchId ? (
              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)]">
                  Moment
                </span>
                <select
                  value={draftSlot}
                  onChange={(e) =>
                    setDraftSlot(e.target.value as AlbumSlot)
                  }
                  className="field !min-h-11"
                >
                  <option value="after">Après-match</option>
                  <option value="before">Avant-match</option>
                </select>
              </label>
            ) : null}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            disabled={saving || !draftImage}
            onClick={() => void handleSaveNew()}
            className="tap-scale btn-primary min-h-12 disabled:opacity-40"
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
          {draftImage && (
            <button
              type="button"
              disabled={saving}
              onClick={clearDraft}
              className="tap-scale min-h-12 rounded-xl border border-[var(--line)] text-sm font-semibold text-[var(--mist)] disabled:opacity-40"
            >
              Annuler
            </button>
          )}
        </div>
      </section>

      {visiblePhotos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--line)] px-6 py-12 text-center text-[var(--mist)]">
          {filterMatchId
            ? "Aucune photo pour ce match."
            : "Aucune photo pour l’instant. Ajoute la première ci-dessus."}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((photo) => (
            <li key={photo.id} className="surface-card overflow-hidden">
              <button
                type="button"
                onClick={() => setLightbox(photo)}
                className="tap-scale relative block w-full"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.image_data}
                  alt={photo.title || "Photo d’équipe"}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover"
                />
                <span className="absolute left-2 top-2 flex flex-col gap-1">
                  {photo.match_sheet_id ? (
                    <span className="rounded-lg bg-black/65 px-2 py-1 text-left text-[10px] font-bold text-white">
                      {albumSlotLabel(photo.album_slot)}
                      {matchLabelById[photo.match_sheet_id]
                        ? ` · ${matchLabelById[photo.match_sheet_id]}`
                        : ""}
                    </span>
                  ) : null}
                </span>
              </button>
              <div className="space-y-2 p-3">
                <input
                  value={titleDrafts[photo.id] ?? photo.title}
                  onChange={(e) =>
                    setTitleDrafts((prev) => ({
                      ...prev,
                      [photo.id]: e.target.value,
                    }))
                  }
                  onBlur={() => void handleSaveTitle(photo)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="field !min-h-10 !px-2.5 !py-1.5 text-sm font-semibold"
                  aria-label="Titre de la photo"
                />
                <div className="grid grid-cols-2 gap-2">
                  {photoWhatsAppHref(photo) ? (
                    <a
                      href={photoWhatsAppHref(photo)}
                      rel="noopener noreferrer"
                      onClick={(e) =>
                        onWhatsAppShareClick(
                          e,
                          photo,
                          photoWhatsAppHref(photo)!,
                        )
                      }
                      className="tap-scale flex min-h-10 items-center justify-center rounded-xl bg-[#25D366] px-3 text-xs font-bold text-[#0b1a10]"
                    >
                      Partager
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleWhatsAppShare(photo)}
                      className="tap-scale flex min-h-10 items-center justify-center rounded-xl bg-[#25D366] px-3 text-xs font-bold text-[#0b1a10]"
                    >
                      Partager
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(photo.id)}
                    className="tap-scale min-h-10 rounded-xl border border-red-500/35 px-3 text-xs font-semibold text-red-200"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-3xl overflow-auto rounded-2xl border border-[var(--line)] bg-[var(--ink-elevated)] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="truncate font-semibold text-white">
                {lightbox.title || "Photo d’équipe"}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="tap-scale min-h-10 rounded-xl px-3 text-sm font-semibold text-[var(--mist)]"
              >
                Fermer
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.image_data}
              alt={lightbox.title || "Photo d’équipe"}
              className="max-h-[75dvh] w-full rounded-xl object-contain"
            />
            <div className="mt-3">
              {photoWhatsAppHref(lightbox) ? (
                <a
                  href={photoWhatsAppHref(lightbox)}
                  rel="noopener noreferrer"
                  onClick={(e) =>
                    onWhatsAppShareClick(
                      e,
                      lightbox,
                      photoWhatsAppHref(lightbox)!,
                    )
                  }
                  className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#25D366] text-sm font-bold text-[#0b1a10]"
                >
                  Partager
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleWhatsAppShare(lightbox)}
                  className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#25D366] text-sm font-bold text-[#0b1a10]"
                >
                  Partager
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
