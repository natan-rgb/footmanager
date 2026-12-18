import { getHostedShareOrigin } from "@/lib/public-share-url";
import { supabase } from "@/lib/supabase/client";

const BUCKET = "club-share";

function supabasePublicUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; mime: string } | null {
  try {
    const [header, raw] = dataUrl.split(",");
    if (!raw) return null;
    const mimeMatch = /^data:([^;]+);/i.exec(header || "");
    const mime = mimeMatch?.[1] || "image/jpeg";
    const binary = atob(raw);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const ext = mime.includes("png")
      ? "png"
      : mime.includes("webp")
        ? "webp"
        : "jpg";
    return { blob: new Blob([bytes], { type: mime }), ext, mime };
  } catch {
    return null;
  }
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) current = next;
    else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Carte image (JPEG) — Storage sert correctement les images
 * (le HTML est forcé en text/plain → page de code).
 */
async function renderTextCardJpeg(title: string, text: string): Promise<Blob> {
  const width = 1080;
  const pad = 72;
  const maxTextWidth = width - pad * 2;
  const lineHeight = 42;
  const titleSize = 52;
  const bodySize = 34;

  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Canvas indisponible");

  measure.font = `700 ${titleSize}px system-ui, sans-serif`;
  const titleLines = wrapLines(measure, title, maxTextWidth);

  measure.font = `500 ${bodySize}px system-ui, sans-serif`;
  const bodyLines: string[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    if (!raw.trim()) {
      bodyLines.push("");
      continue;
    }
    bodyLines.push(...wrapLines(measure, raw, maxTextWidth));
  }
  const clipped = bodyLines.slice(0, 40);

  const height = Math.max(
    1200,
    pad * 2 +
      48 +
      titleLines.length * (titleSize + 12) +
      48 +
      clipped.length * lineHeight +
      80,
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#070f14");
  bg.addColorStop(0.55, "#0c1820");
  bg.addColorStop(1, "#0a2a22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(60, 224, 173, 0.14)";
  ctx.fillRect(pad, pad, 260, 52);
  ctx.fillStyle = "#3ce0ad";
  ctx.font = "600 26px system-ui, sans-serif";
  ctx.fillText("FootManager", pad + 28, pad + 35);

  let y = pad + 120;
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${titleSize}px system-ui, sans-serif`;
  for (const line of titleLines) {
    ctx.fillText(line, pad, y);
    y += titleSize + 12;
  }

  y += 28;
  ctx.fillStyle = "rgba(160, 210, 220, 0.16)";
  ctx.fillRect(pad, y, maxTextWidth, 2);
  y += 48;

  ctx.fillStyle = "rgba(244, 247, 242, 0.92)";
  ctx.font = `500 ${bodySize}px system-ui, sans-serif`;
  for (const line of clipped) {
    if (line) ctx.fillText(line, pad, y);
    y += lineHeight;
  }

  ctx.fillStyle = "rgba(155, 181, 164, 0.9)";
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillText("Partagé par le staff", pad, height - 40);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.88),
  );
  if (!blob) throw new Error("Export image impossible");
  return blob;
}

/** URL publique HTTPS d’une photo (fichier Storage). */
export function buildStoredPhotoShareUrl(shareToken: string, ext = "jpg"): string {
  return supabasePublicUrl(`photos/${shareToken}.${ext}`);
}

/**
 * Publie la photo dans le bucket public et renvoie l’URL HTTPS.
 * WhatsApp affiche directement l’image (lien cliquable).
 */
export async function publishTeamPhotoShare(options: {
  shareToken: string;
  imageData: string;
}): Promise<{ url: string } | { error: string }> {
  const parsed = dataUrlToBlob(options.imageData);
  if (!parsed) return { error: "Image illisible." };

  const path = `photos/${options.shareToken}.${parsed.ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, parsed.blob, {
    upsert: true,
    contentType: parsed.mime,
    cacheControl: "3600",
  });

  if (error) return { error: error.message };
  return { url: supabasePublicUrl(path) };
}

/** URL publique HTTPS d’une carte axes de progrès (image). */
export function buildStoredWorkPointsShareUrl(shareToken: string): string {
  return supabasePublicUrl(`joueurs/${shareToken}.jpg`);
}

/**
 * Publie un partage texte.
 * - App hébergée → vraie page /partage/note/[token]
 * - Sinon → image JPEG Storage (WhatsApp cliquable en local)
 */
export async function publishTextSharePage(options: {
  title: string;
  text: string;
}): Promise<{ url: string } | { error: string }> {
  try {
    const origin = getHostedShareOrigin();
    if (origin) {
      const { data, error } = await supabase
        .from("share_notes")
        .insert({
          title: options.title.trim() || "Partage FootManager",
          body: options.text.trim(),
        })
        .select("share_token")
        .single();
      if (error || !data?.share_token) {
        return { error: error?.message || "Publication impossible." };
      }
      return { url: `${origin}/partage/note/${data.share_token}` };
    }

    if (typeof document === "undefined") {
      return { error: "Partage disponible uniquement dans le navigateur." };
    }
    const token =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const blob = await renderTextCardJpeg(options.title, options.text);
    const path = `pages/${token}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      upsert: true,
      contentType: "image/jpeg",
      cacheControl: "60",
    });
    if (error) return { error: error.message };
    return { url: supabasePublicUrl(path) };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Publication impossible.",
    };
  }
}

/**
 * Publie les axes de progrès.
 * - App hébergée → URL de la vraie page /partage/[token] (rien à uploader)
 * - Sinon → image JPEG Storage
 */
export async function publishWorkPointsSharePage(options: {
  shareToken: string;
  teamName: string;
  playerName: string;
  jersey: string | number;
  position: string;
  lines: string[];
}): Promise<{ url: string } | { error: string }> {
  try {
    const origin = getHostedShareOrigin();
    if (origin) {
      return { url: `${origin}/partage/${options.shareToken}` };
    }

    if (typeof document === "undefined") {
      return { error: "Partage disponible uniquement dans le navigateur." };
    }

    const linesText =
      options.lines.length > 0
        ? options.lines.map((l, i) => `${i + 1}. ${l}`).join("\n")
        : "Aucun axe noté pour le moment.";

    const blob = await renderTextCardJpeg(
      `Axes · ${options.playerName} (n°${options.jersey})`,
      `${options.teamName} · ${options.position}\n\n${linesText}\n\nTravaille à l’entraînement · Merci`,
    );

    const path = `joueurs/${options.shareToken}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      upsert: true,
      contentType: "image/jpeg",
      cacheControl: "60",
    });
    if (error) return { error: error.message };
    return { url: supabasePublicUrl(path) };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Publication impossible.",
    };
  }
}
