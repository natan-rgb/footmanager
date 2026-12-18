import { buildStoredWorkPointsShareUrl } from "@/lib/club-share-storage";
import { playerDisplayName } from "@/lib/player-profile";
import {
  getHostedShareOrigin,
  isLocalOrLanShareUrl,
} from "@/lib/public-share-url";
import type { Player } from "@/lib/types";

export type WorkPointsPlayer = Pick<
  Player,
  "name" | "first_name" | "last_name" | "jersey_number" | "work_points"
>;

/** Découpe les notes coach en puces lisibles. */
export function parseWorkPointLines(raw: string): string[] {
  return raw
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/^[\s•\-–—*·]+/, "")
        .replace(/^\d+[.)]\s*/, "")
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 8);
}

/**
 * Court message parents — pas le copier-coller des notes coach.
 * Ton simple, prêt à envoyer.
 */
export function buildWorkPointsParentNote(player: WorkPointsPlayer): string {
  const name = playerDisplayName(player);
  const jersey = player.jersey_number ? ` (n°${player.jersey_number})` : "";
  const lines = parseWorkPointLines(player.work_points ?? "");

  if (lines.length === 0) {
    return `Bonjour 👋\nPetit point sur ${name}${jersey} — on vous tient au courant des axes de progrès très bientôt.`;
  }

  const bullets = lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
  return [
    `Bonjour 👋`,
    ``,
    `Axes de progrès pour ${name}${jersey} :`,
    bullets,
    ``,
    `On travaille ça à l’entraînement. Merci pour votre soutien !`,
  ].join("\n");
}

/** @deprecated alias — préférer buildWorkPointsParentNote */
export function buildWorkPointsShareText(player: WorkPointsPlayer): string {
  return buildWorkPointsParentNote(player);
}

/**
 * Lien axes de progrès.
 * - App hébergée en HTTPS public → vraie page /partage/[token]
 * - Local / Wi‑Fi → image Storage (WhatsApp cliquable)
 */
export function buildWorkPointsShareUrl(shareToken: string): string {
  const origin = getHostedShareOrigin();
  if (origin) {
    return `${origin}/partage/${shareToken}`;
  }
  return buildStoredWorkPointsShareUrl(shareToken);
}

export function isShareUrlReachableFromPhone(url: string): boolean {
  return !isLocalOrLanShareUrl(url);
}

/** Message WhatsApp = uniquement l’URL de la page (rien d’autre). */
export function buildWorkPointsLinkMessage(
  _player: WorkPointsPlayer,
  shareToken: string,
): string {
  return buildWorkPointsShareUrl(shareToken);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

/**
 * Carte visuelle (image) à envoyer aux parents —
 * autre manière que le texte mot à mot.
 */
export async function buildWorkPointsShareCard(
  player: WorkPointsPlayer,
  teamName = "FootManager",
): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  const name = playerDisplayName(player);
  const jersey = player.jersey_number ? String(player.jersey_number) : "—";
  const lines = parseWorkPointLines(player.work_points ?? "");

  // Fond
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#070f14");
  bg.addColorStop(0.55, "#0c1820");
  bg.addColorStop(1, "#0a2a22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Halo
  const glow = ctx.createRadialGradient(
    width * 0.8,
    height * 0.15,
    40,
    width * 0.75,
    height * 0.2,
    420,
  );
  glow.addColorStop(0, "rgba(60, 224, 173, 0.28)");
  glow.addColorStop(1, "rgba(60, 224, 173, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Encadré
  ctx.strokeStyle = "rgba(160, 210, 220, 0.16)";
  ctx.lineWidth = 4;
  roundRect(ctx, 48, 48, width - 96, height - 96, 36);
  ctx.stroke();

  // Badge club
  ctx.fillStyle = "rgba(60, 224, 173, 0.14)";
  roundRect(ctx, 88, 96, 280, 56, 28);
  ctx.fill();
  ctx.fillStyle = "#3ce0ad";
  ctx.font = "600 28px system-ui, sans-serif";
  ctx.fillText(teamName.slice(0, 22), 112, 133);

  // Titre
  ctx.fillStyle = "rgba(143, 168, 178, 0.95)";
  ctx.font = "600 26px system-ui, sans-serif";
  ctx.fillText("AXES DE PROGRÈS", 88, 220);

  // Nom
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 64px system-ui, sans-serif";
  const nameLines = wrapCanvasText(ctx, name.toUpperCase(), width - 360);
  let y = 300;
  for (const line of nameLines.slice(0, 2)) {
    ctx.fillText(line, 88, y);
    y += 74;
  }

  // Maillot
  ctx.beginPath();
  ctx.arc(width - 160, 280, 70, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fill();
  ctx.strokeStyle = "rgba(60, 224, 173, 0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#3ce0ad";
  ctx.font = "700 44px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(jersey, width - 160, 295);
  ctx.textAlign = "left";

  // Liste
  let listY = Math.max(y + 40, 420);
  const maxBox = height - 180;
  const items = lines.length > 0 ? lines : ["À définir avec le staff"];

  items.forEach((item, index) => {
    if (listY > maxBox) return;
    // pastille
    ctx.beginPath();
    ctx.arc(120, listY - 10, 22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(60, 224, 173, 0.18)";
    ctx.fill();
    ctx.fillStyle = "#3ce0ad";
    ctx.font = "700 24px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(index + 1), 120, listY - 2);
    ctx.textAlign = "left";

    ctx.fillStyle = "#eaf6f3";
    ctx.font = "500 34px system-ui, sans-serif";
    const wrapped = wrapCanvasText(ctx, item, width - 280);
    for (const wl of wrapped.slice(0, 3)) {
      ctx.fillText(wl, 170, listY);
      listY += 46;
    }
    listY += 28;
  });

  // Pied
  ctx.fillStyle = "rgba(143, 168, 178, 0.85)";
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillText("Travaille à l’entraînement · Merci pour votre soutien", 88, height - 100);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Image non générée"));
      },
      "image/png",
      0.95,
    );
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Partage la carte image (+ courte légende). */
export async function shareWorkPointsCard(options: {
  player: WorkPointsPlayer;
  teamName?: string;
  shareToken?: string;
}): Promise<"shared" | "downloaded" | "cancelled" | "unavailable"> {
  const blob = await buildWorkPointsShareCard(
    options.player,
    options.teamName,
  );
  const file = new File(
    [blob],
    `axes-${(options.player.first_name || options.player.name || "joueur")
      .toLowerCase()
      .replace(/\s+/g, "-")}.png`,
    { type: "image/png" },
  );
  // Pas de long texte : uniquement le lien si un token est fourni
  const caption = options.shareToken
    ? buildWorkPointsShareUrl(options.shareToken)
    : "";

  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.share &&
      navigator.canShare?.({ files: [file] })
    ) {
      await navigator.share({
        files: [file],
        title: "Axes de progrès",
        text: caption,
      });
      return "shared";
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") return "cancelled";
  }

  // Fallback : télécharger l’image
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
    return "downloaded";
  } catch {
    return "unavailable";
  }
}
