"use client";

import { useEffect, useRef, useState } from "react";
import {
  buildMatchSheetShareUrl,
  buildQrImageUrl,
  ensureMatchSheetShareToken,
} from "@/lib/match-sheet-share";
import {
  copyShareText,
  shareNative,
  sharePreferWhatsApp,
  shareResultMessage,
} from "@/lib/share";
import { toastInfo } from "@/lib/toast";

type Props = {
  matchId: string;
  existingToken?: string | null;
  opponent: string;
  open: boolean;
  onClose: () => void;
  onToken: (token: string) => void;
};

async function shareQrWithImage(options: {
  url: string;
  opponent: string;
}): Promise<"shared" | "cancelled" | "fallback"> {
  const title = `Feuille vs ${options.opponent.trim() || "Adversaire"}`;
  const text = `Scan ce QR pour voir la compo (sans compte) :\n${options.url}`;

  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      const qrSrc = buildQrImageUrl(options.url, 512);
      let file: File | null = null;
      try {
        const res = await fetch(qrSrc);
        if (res.ok) {
          const blob = await res.blob();
          file = new File([blob], "feuille-qr.png", {
            type: blob.type || "image/png",
          });
        }
      } catch {
        file = null;
      }

      if (
        file &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title,
          text,
          url: options.url,
          files: [file],
        });
        return "shared";
      }

      await navigator.share({ title, text, url: options.url });
      return "shared";
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") return "cancelled";
  }

  return "fallback";
}

export function MatchSheetQrModal({
  matchId,
  existingToken,
  opponent,
  open,
  onClose,
  onToken,
}: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    async function prepare() {
      setBusy(true);
      setError(null);
      const result = await ensureMatchSheetShareToken(matchId, existingToken);
      if (cancelled) return;
      if ("error" in result) {
        setError(result.error);
        setUrl(null);
        setBusy(false);
        return;
      }
      onTokenRef.current(result.token);
      setUrl(buildMatchSheetShareUrl(result.token));
      setBusy(false);
    }
    void prepare();
    return () => {
      cancelled = true;
    };
  }, [open, matchId, existingToken]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="QR feuille de match"
        className="w-full max-w-sm rounded-t-3xl border border-[var(--line)] bg-[var(--panel-solid)] p-4 shadow-2xl sm:rounded-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-white">QR parents</p>
            <p className="text-xs text-[var(--mist)]">
              vs {opponent.trim() || "Adversaire"} — scan sans compte
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-[var(--mist)]"
          >
            Fermer
          </button>
        </div>

        {busy ? (
          <p className="py-10 text-center text-sm text-[var(--mist)]">
            Préparation du QR…
          </p>
        ) : error ? (
          <p className="py-6 text-center text-sm text-red-300">{error}</p>
        ) : url ? (
          <div className="space-y-3">
            <div className="mx-auto flex justify-center rounded-2xl bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buildQrImageUrl(url, 220)}
                alt="QR code feuille de match"
                width={220}
                height={220}
                className="h-[220px] w-[220px]"
                crossOrigin="anonymous"
              />
            </div>
            <p className="break-all text-center text-[11px] text-[var(--mist)]">
              {url}
            </p>
            <button
              type="button"
              disabled={sharing}
              className="tap-scale flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--turf-bright)] text-sm font-semibold text-[var(--ink)] disabled:opacity-60"
              onClick={async () => {
                setSharing(true);
                const label = opponent.trim() || "Adversaire";
                const result = await shareQrWithImage({ url, opponent: label });
                if (result === "shared") {
                  toastInfo("QR proposé au partage.");
                  setSharing(false);
                  return;
                }
                if (result === "cancelled") {
                  setSharing(false);
                  return;
                }

                const text = `Scan ce QR / ouvre le lien pour la compo :\n${url}`;
                const title = `Feuille vs ${label}`;
                const viaWa = await sharePreferWhatsApp({ title, text });
                if (viaWa === "unavailable") {
                  const native = await shareNative({ title, text });
                  const msg = shareResultMessage(native);
                  if (msg) toastInfo(msg);
                  else if (native === "unavailable") {
                    const ok = await copyShareText(url);
                    toastInfo(ok ? "Lien copié." : "Partage indisponible.");
                  }
                } else {
                  const msg = shareResultMessage(viaWa);
                  if (msg) toastInfo(msg);
                }
                setSharing(false);
              }}
            >
              {sharing ? "Partage…" : "Partager le QR"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="tap-scale min-h-11 rounded-xl border border-[var(--line)] text-sm font-semibold text-white"
                onClick={async () => {
                  const ok = await copyShareText(url);
                  toastInfo(ok ? "Lien copié." : "Copie impossible.");
                }}
              >
                Copier le lien
              </button>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="tap-scale inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--turf-bright)]/50 text-sm font-semibold text-[var(--turf-bright)]"
              >
                Ouvrir
              </a>
            </div>
            <p className="text-center text-[11px] text-[var(--mist)]">
              Partage le QR (ou le lien) : WhatsApp, Messages, Mail…
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
