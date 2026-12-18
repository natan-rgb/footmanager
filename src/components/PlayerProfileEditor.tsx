"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  composePlayerName,
  playerDisplayName,
  splitLegacyPlayerName,
} from "@/lib/player-profile";
import { publishWorkPointsSharePage } from "@/lib/club-share-storage";
import { buildWhatsAppSendHref, copyShareText } from "@/lib/share";
import { toastError, toastInfo, toastSuccess } from "@/lib/toast";
import { supabase } from "@/lib/supabase/client";
import { fetchTeamName } from "@/lib/team";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  POSITIONS,
  PREFERRED_FEET,
  type Player,
  type PlayerPosition,
  type PreferredFoot,
} from "@/lib/types";
import {
  buildWorkPointsShareUrl,
  isShareUrlReachableFromPhone,
  parseWorkPointLines,
} from "@/lib/work-points-share";

type Props = {
  playerId: string;
};

export function PlayerProfileEditor({ playerId }: Props) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [jersey, setJersey] = useState("");
  const [position, setPosition] = useState<PlayerPosition>("MIL");
  const [foot, setFoot] = useState<PreferredFoot>("droit");
  const [parentPhone1, setParentPhone1] = useState("");
  const [parentPhone2, setParentPhone2] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [workPoints, setWorkPoints] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const { data, error: err } = await supabase
      .from("players")
      .select("*")
      .eq("id", playerId)
      .maybeSingle();

    if (err) {
      setError(err.message);
      setPlayer(null);
      setLoading(false);
      return;
    }
    if (!data) {
      setError("Joueur introuvable.");
      setPlayer(null);
      setLoading(false);
      return;
    }

    const p = data as Player;
    setPlayer(p);
    let first = (p.first_name ?? "").trim();
    let last = (p.last_name ?? "").trim();
    if (!first && !last && p.name) {
      const split = splitLegacyPlayerName(p.name);
      first = split.first_name;
      last = split.last_name;
    }
    setFirstName(first);
    setLastName(last);
    setJersey(String(p.jersey_number ?? ""));
    setPosition(p.position ?? "MIL");
    setFoot(p.preferred_foot ?? "droit");
    setParentPhone1(p.parent_phone_1 ?? "");
    setParentPhone2(p.parent_phone_2 ?? "");
    setMedicalNotes(p.medical_notes ?? "");
    setWorkPoints(p.work_points ?? "");
    if (p.share_token) {
      setShareUrl(buildWorkPointsShareUrl(p.share_token));
    } else {
      setShareUrl(null);
    }
    setLoading(false);
  }, [playerId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Crée le jeton de partage dès l’ouverture de la fiche
  useEffect(() => {
    if (!player || player.share_token) return;
    let cancelled = false;
    void (async () => {
      const token =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const { data, error: err } = await supabase
        .from("players")
        .update({
          share_token: token,
          updated_at: new Date().toISOString(),
        })
        .eq("id", player.id)
        .select("share_token")
        .single();
      if (cancelled || err) return;
      const next = (data?.share_token as string) || token;
      setPlayer((prev) => (prev ? { ...prev, share_token: next } : prev));
      setShareUrl(buildWorkPointsShareUrl(next));
    })();
    return () => {
      cancelled = true;
    };
  }, [player]);

  // Publie la page HTML publique (Storage) pour WhatsApp
  useEffect(() => {
    if (!player?.share_token) return;
    let cancelled = false;
    void (async () => {
      const teamName = await fetchTeamName();
      if (cancelled) return;
      const published = await publishWorkPointsSharePage({
        shareToken: player.share_token,
        teamName,
        playerName: playerDisplayName({
          ...player,
          first_name: firstName || player.first_name,
          last_name: lastName || player.last_name,
        }),
        jersey: jersey || player.jersey_number,
        position: POSITION_LABELS[position] ?? position,
        lines: parseWorkPointLines(workPoints),
      });
      if (cancelled) return;
      if ("error" in published) {
        setError(published.error);
        return;
      }
      setShareUrl(published.url);
    })();
    return () => {
      cancelled = true;
    };
  }, [player, firstName, lastName, jersey, position, workPoints]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!player) return;

    const jerseyNum = Number(jersey);
    if (!firstName.trim() && !lastName.trim()) {
      setError("Indique au moins un prénom ou un nom.");
      return;
    }
    if (!Number.isInteger(jerseyNum) || jerseyNum < 1 || jerseyNum > 99) {
      setError("Numéro de maillot entre 1 et 99.");
      return;
    }

    setSaving(true);
    setError(null);

    const { data: others } = await supabase
      .from("players")
      .select("id")
      .eq("jersey_number", jerseyNum)
      .neq("id", player.id)
      .limit(1);

    if (others && others.length > 0) {
      setError(`Le numéro ${jerseyNum} est déjà pris.`);
      setSaving(false);
      return;
    }

    const displayName = composePlayerName(firstName, lastName);
    const { data, error: err } = await supabase
      .from("players")
      .update({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        name: displayName,
        jersey_number: jerseyNum,
        position,
        preferred_foot: foot,
        parent_phone_1: parentPhone1.trim(),
        parent_phone_2: parentPhone2.trim(),
        medical_notes: medicalNotes.trim(),
        work_points: workPoints.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", player.id)
      .select()
      .single();

    if (err) setError(err.message);
    else if (data) {
      setPlayer(data as Player);
      toastSuccess("Fiche enregistrée.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setSaving(false);
  }

  /** Sauve les points sans bloquer le clic WhatsApp (sinon iPhone bloque). */
  function persistWorkPointsInBackground() {
    if (!player) return;
    void supabase
      .from("players")
      .update({
        work_points: workPoints.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", player.id)
      .then(({ error: err }) => {
        if (err) setError(err.message);
      });
  }

  async function copyPageLink() {
    if (!player?.share_token) {
      setError("Lien pas encore prêt — réessaie dans 1 seconde.");
      return;
    }
    setSharing(true);
    setError(null);
    persistWorkPointsInBackground();
    const url = shareUrl || buildWorkPointsShareUrl(player.share_token);
    const ok = await copyShareText(url);
    if (!ok) {
      setError("Copie impossible.");
      toastError("Copie impossible.");
    } else toastSuccess(`Lien copié : ${url}`);
    setSharing(false);
  }

  const pageShareUrl = player?.share_token
    ? buildWorkPointsShareUrl(player.share_token)
    : shareUrl;
  const whatsappHref = pageShareUrl
    ? buildWhatsAppSendHref(pageShareUrl)
    : undefined;

  if (loading) {
    return <p className="text-[var(--mist)]">Chargement de la fiche…</p>;
  }

  if (!player) {
    return (
      <div className="space-y-3">
        {error && (
          <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
            {error}
          </p>
        )}
        <Link
          href="/joueurs"
          className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--turf-bright)]"
        >
          ← Retour à l’effectif
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="space-y-2.5 pb-[calc(8.75rem+env(safe-area-inset-bottom))] sm:space-y-4 sm:pb-0"
    >
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
          {error}
        </p>
      )}
      <section className="surface-card flex items-center gap-2.5 p-2.5 sm:gap-3 sm:p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-[family-name:var(--font-display)] text-xl text-[var(--turf-bright)] sm:h-14 sm:w-14 sm:text-2xl">
          {jersey || player.jersey_number}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-[family-name:var(--font-display)] text-lg uppercase tracking-wide text-white sm:text-2xl">
            {playerDisplayName({
              name: player.name,
              first_name: firstName,
              last_name: lastName,
            })}
          </p>
          <p className="text-xs text-[var(--mist)] sm:text-sm">
            {POSITION_LABELS[position]} · {FOOT_LABELS[foot]}
          </p>
        </div>
      </section>

      <section className="surface-card space-y-2.5 p-2.5 sm:space-y-3 sm:p-4">
        <p className="font-[family-name:var(--font-display)] text-sm tracking-wide text-white sm:text-lg">
          Identité
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
              Prénom
            </span>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Prénom"
              autoComplete="given-name"
              autoCapitalize="words"
              enterKeyHint="next"
              className="field !min-h-11 !px-3 !py-2.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
              Nom
            </span>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Nom"
              autoComplete="family-name"
              autoCapitalize="characters"
              enterKeyHint="next"
              className="field !min-h-11 !px-3 !py-2.5"
            />
          </label>
          <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
              N° maillot
            </span>
            <input
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={1}
              max={99}
              value={jersey}
              onChange={(e) => setJersey(e.target.value)}
              enterKeyHint="done"
              className="field !min-h-11 !px-3 !py-2.5"
              required
            />
          </label>
        </div>
      </section>

      <section className="surface-card space-y-2.5 p-2.5 sm:space-y-3 sm:p-4">
        <p className="font-[family-name:var(--font-display)] text-sm tracking-wide text-white sm:text-lg">
          Poste & pied fort
        </p>
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
            Poste
          </p>
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {POSITIONS.map((pos) => {
              const active = position === pos;
              return (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosition(pos)}
                  className={`tap-scale min-h-11 rounded-xl px-1.5 text-[11px] font-semibold leading-tight transition sm:px-3 sm:text-sm ${
                    active
                      ? "bg-[var(--turf)] text-white"
                      : "border border-[var(--line)] text-[var(--mist)]"
                  }`}
                >
                  {POSITION_LABELS[pos]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
            Pied fort
          </p>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {PREFERRED_FEET.map((f) => {
              const active = foot === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFoot(f)}
                  className={`tap-scale min-h-11 rounded-xl px-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "bg-[var(--turf)] text-white"
                      : "border border-[var(--line)] text-[var(--mist)]"
                  }`}
                >
                  {FOOT_LABELS[f]}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="surface-card space-y-2.5 p-2.5 sm:space-y-3 sm:p-4">
        <p className="font-[family-name:var(--font-display)] text-sm tracking-wide text-white sm:text-lg">
          Parents / urgences
        </p>
        <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
              N° parent 1
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={parentPhone1}
              onChange={(e) => setParentPhone1(e.target.value)}
              placeholder="06 12 34 56 78"
              autoComplete="tel"
              enterKeyHint="next"
              className="field !min-h-11 !px-3 !py-2.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mist)] sm:text-xs">
              N° parent 2
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={parentPhone2}
              onChange={(e) => setParentPhone2(e.target.value)}
              placeholder="06 98 76 54 32"
              autoComplete="tel"
              enterKeyHint="done"
              className="field !min-h-11 !px-3 !py-2.5"
            />
          </label>
        </div>
      </section>

      <section className="surface-card space-y-2 p-2.5 sm:space-y-2.5 sm:p-4">
        <div>
          <p className="font-[family-name:var(--font-display)] text-sm tracking-wide text-white sm:text-lg">
            Notes médicales
          </p>
          <p className="text-[11px] text-[var(--mist)] sm:text-xs">
            Allergies, asthme, traitement…
          </p>
        </div>
        <textarea
          value={medicalNotes}
          onChange={(e) => setMedicalNotes(e.target.value)}
          rows={3}
          placeholder="Ex. Asthme — ventoline dans le sac"
          enterKeyHint="done"
          className="field min-h-[5.5rem] w-full resize-y !px-3 !py-2.5"
        />
      </section>

      <section className="surface-card space-y-2 p-2.5 sm:space-y-2.5 sm:p-4">
        <div>
          <p className="font-[family-name:var(--font-display)] text-sm tracking-wide text-white sm:text-lg">
            Points à travailler
          </p>
          <p className="text-[11px] text-[var(--mist)] sm:text-xs">
            Axes à partager aux parents
          </p>
        </div>
        <textarea
          value={workPoints}
          onChange={(e) => setWorkPoints(e.target.value)}
          rows={4}
          placeholder={"Ex.\n• Contrôle sous pression\n• Remises en une touche"}
          enterKeyHint="done"
          className="field min-h-[6.5rem] w-full resize-y !px-3 !py-2.5"
        />
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {whatsappHref ? (
            <a
              href={whatsappHref}
              // Pas de target=_blank sur Android : sinon Chrome au lieu de WhatsApp
              rel="noopener noreferrer"
              onClick={(e) => {
                persistWorkPointsInBackground();
                toastInfo("WhatsApp ouvert avec le lien de la page.");
                // Sur Android, force l’ouverture de l’app
                if (/android/i.test(navigator.userAgent || "")) {
                  e.preventDefault();
                  window.location.href = whatsappHref;
                }
              }}
              className="tap-scale flex min-h-12 w-full items-center justify-center rounded-xl bg-[#25D366] text-sm font-bold text-[#0b1a10]"
            >
              WhatsApp (lien page)
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#25D366] text-sm font-bold text-[#0b1a10] opacity-40"
            >
              Préparation du lien…
            </button>
          )}
          <button
            type="button"
            disabled={sharing || !pageShareUrl}
            onClick={() => void copyPageLink()}
            className="tap-scale flex min-h-12 w-full items-center justify-center rounded-xl border border-[var(--line)] text-sm font-semibold text-white disabled:opacity-40"
          >
            Copier le lien
          </button>
        </div>
        {pageShareUrl && (
          <a
            href={pageShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block break-all rounded-lg border border-[var(--turf-bright)]/30 bg-black/20 px-2.5 py-2 text-[11px] text-[var(--turf-bright)]"
          >
            {pageShareUrl}
          </a>
        )}
        {pageShareUrl && !isShareUrlReachableFromPhone(pageShareUrl) && (
          <p className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-100">
            Ce lien est local (Wi‑Fi) : WhatsApp le grise souvent. Le partage
            doit utiliser le lien HTTPS public.
          </p>
        )}
        <p className="text-[11px] text-[var(--mist)]">
          Le lien WhatsApp est une page HTTPS publique (ouvrable hors Wi‑Fi).
        </p>
      </section>

      <div className="hidden gap-2 sm:flex sm:justify-end">
        <Link
          href="/joueurs"
          className="tap-scale inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 px-4 text-sm font-semibold text-white"
        >
          Retour
        </Link>
        {whatsappHref ? (
          <a
            href={whatsappHref}
            rel="noopener noreferrer"
            onClick={(e) => {
              persistWorkPointsInBackground();
              if (/android/i.test(navigator.userAgent || "")) {
                e.preventDefault();
                window.location.href = whatsappHref;
              }
            }}
            className="tap-scale inline-flex min-h-12 items-center justify-center rounded-xl bg-[#25D366] px-4 text-sm font-bold text-[#0b1a10]"
          >
            WhatsApp
          </a>
        ) : null}
        <button
          type="submit"
          disabled={saving}
          className="tap-scale btn-primary min-h-12 disabled:opacity-40"
        >
          {saving ? "Enregistrement…" : "Enregistrer la fiche"}
        </button>
      </div>

      <div className="mobile-sticky-cta fixed inset-x-0 bottom-[calc(4.85rem+env(safe-area-inset-bottom))] z-30 border-t border-[var(--line)] bg-[var(--ink)] px-3 py-2 sm:hidden">
        <div className="mx-auto grid max-w-6xl grid-cols-[auto_1fr_1.35fr] gap-1.5">
          <Link
            href="/joueurs"
            className="tap-scale inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 px-3 text-sm font-semibold text-white"
          >
            ←
          </Link>
          {whatsappHref ? (
            <a
              href={whatsappHref}
              rel="noopener noreferrer"
              onClick={(e) => {
                persistWorkPointsInBackground();
                if (/android/i.test(navigator.userAgent || "")) {
                  e.preventDefault();
                  window.location.href = whatsappHref;
                }
              }}
              className="tap-scale flex min-h-12 items-center justify-center rounded-xl bg-[#25D366] text-xs font-bold text-[#0b1a10]"
            >
              Lien WA
            </a>
          ) : (
            <span className="flex min-h-12 items-center justify-center rounded-xl bg-[#25D366]/40 text-xs font-bold text-[#0b1a10]">
              …
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="tap-scale btn-primary min-h-12 !px-2 text-sm disabled:opacity-40"
          >
            {saving ? "…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </form>
  );
}
