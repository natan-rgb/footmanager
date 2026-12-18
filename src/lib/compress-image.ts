/** Compresse une image navigateur → JPEG data URL plus léger. */

const DEFAULT_MAX_EDGE = 1600;
const DEFAULT_QUALITY = 0.82;
const DEFAULT_MAX_BYTES = 800_000;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible de lire l’image."));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Impossible de lire le fichier."));
    };
    reader.onerror = () => reject(new Error("Impossible de lire le fichier."));
    reader.readAsDataURL(file);
  });
}

/**
 * Réduit la taille d’une photo avant stockage en base.
 * Retourne un data URL JPEG (ou l’original si déjà assez léger / non bitmap).
 */
export async function compressImageFile(
  file: File,
  options?: {
    maxEdge?: number;
    quality?: number;
    maxBytes?: number;
  },
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choisis une image (PNG, JPG…).");
  }

  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxEdge = options?.maxEdge ?? DEFAULT_MAX_EDGE;
  const quality = options?.quality ?? DEFAULT_QUALITY;

  const original = await readFileAsDataUrl(file);
  // Déjà sous la limite et JPEG : pas besoin de recompresser
  if (file.size <= maxBytes && /image\/jpe?g/i.test(file.type)) {
    return original;
  }

  const img = await loadImage(original);
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return original;

  ctx.drawImage(img, 0, 0, width, height);

  let q = quality;
  let dataUrl = canvas.toDataURL("image/jpeg", q);
  // Si encore trop lourd, baisse la qualité progressivement
  while (dataUrl.length > maxBytes * 1.37 && q > 0.45) {
    q -= 0.08;
    dataUrl = canvas.toDataURL("image/jpeg", q);
  }

  return dataUrl;
}
