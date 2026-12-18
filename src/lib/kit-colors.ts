export type KitColorOption = {
  id: string;
  label: string;
  value: string;
};

export const KIT_COLORS: KitColorOption[] = [
  { id: "vert", label: "Vert", value: "#1a6b3c" },
  { id: "bleu", label: "Bleu", value: "#1d4ed8" },
  { id: "rouge", label: "Rouge", value: "#c41e3a" },
  { id: "blanc", label: "Blanc", value: "#f5f5f5" },
  { id: "noir", label: "Noir", value: "#111111" },
  { id: "jaune", label: "Jaune", value: "#eab308" },
  { id: "ciel", label: "Bleu ciel", value: "#38bdf8" },
  { id: "bordeaux", label: "Bordeaux", value: "#7f1d1d" },
  { id: "gris", label: "Gris", value: "#6b7280" },
];

export const DEFAULT_KIT_COLOR = "#1a6b3c";
export const DEFAULT_OPPONENT_KIT_COLOR = "#c41e3a";

/** Text color for numbers on the jersey circle */
export function kitNumberColor(bg: string): string {
  const hex = bg.replace("#", "");
  if (hex.length !== 6) return "#ffffff";
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#111111" : "#ffffff";
}

export function kitLabel(value: string): string {
  return KIT_COLORS.find((c) => c.value === value)?.label ?? value;
}
