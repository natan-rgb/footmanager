import type { MatchFormat } from "@/lib/types";

export type { MatchFormat };

export type PitchSlot = {
  index: number;
  /** 0–100 from left */
  x: number;
  /** 0–100 from top (attacking upward) */
  y: number;
  label: string;
};

export type FormationDef = {
  id: string;
  name: string;
  format: MatchFormat;
  slots: PitchSlot[];
};

/** Slots are ordered GK → defenders → midfield → attack (bottom to top). */
export const FORMATIONS_11: FormationDef[] = [
  {
    id: "4-3-3",
    name: "4-3-3",
    format: "11",
    slots: [
      { index: 0, x: 50, y: 90, label: "GB" },
      { index: 1, x: 15, y: 72, label: "DG" },
      { index: 2, x: 38, y: 75, label: "DC" },
      { index: 3, x: 62, y: 75, label: "DC" },
      { index: 4, x: 85, y: 72, label: "DD" },
      { index: 5, x: 28, y: 48, label: "MG" },
      { index: 6, x: 50, y: 52, label: "MC" },
      { index: 7, x: 72, y: 48, label: "MD" },
      { index: 8, x: 18, y: 22, label: "AG" },
      { index: 9, x: 50, y: 18, label: "BU" },
      { index: 10, x: 82, y: 22, label: "AD" },
    ],
  },
  {
    id: "4-4-2",
    name: "4-4-2",
    format: "11",
    slots: [
      { index: 0, x: 50, y: 90, label: "GB" },
      { index: 1, x: 15, y: 72, label: "DG" },
      { index: 2, x: 38, y: 75, label: "DC" },
      { index: 3, x: 62, y: 75, label: "DC" },
      { index: 4, x: 85, y: 72, label: "DD" },
      { index: 5, x: 15, y: 48, label: "MG" },
      { index: 6, x: 38, y: 50, label: "MC" },
      { index: 7, x: 62, y: 50, label: "MC" },
      { index: 8, x: 85, y: 48, label: "MD" },
      { index: 9, x: 38, y: 20, label: "AT" },
      { index: 10, x: 62, y: 20, label: "AT" },
    ],
  },
  {
    id: "4-2-3-1",
    name: "4-2-3-1",
    format: "11",
    slots: [
      { index: 0, x: 50, y: 90, label: "GB" },
      { index: 1, x: 15, y: 72, label: "DG" },
      { index: 2, x: 38, y: 75, label: "DC" },
      { index: 3, x: 62, y: 75, label: "DC" },
      { index: 4, x: 85, y: 72, label: "DD" },
      { index: 5, x: 35, y: 58, label: "MDC" },
      { index: 6, x: 65, y: 58, label: "MDC" },
      { index: 7, x: 18, y: 36, label: "MG" },
      { index: 8, x: 50, y: 34, label: "MOC" },
      { index: 9, x: 82, y: 36, label: "MD" },
      { index: 10, x: 50, y: 14, label: "BU" },
    ],
  },
  {
    id: "3-5-2",
    name: "3-5-2",
    format: "11",
    slots: [
      { index: 0, x: 50, y: 90, label: "GB" },
      { index: 1, x: 25, y: 74, label: "DC" },
      { index: 2, x: 50, y: 76, label: "DC" },
      { index: 3, x: 75, y: 74, label: "DC" },
      { index: 4, x: 10, y: 48, label: "ALG" },
      { index: 5, x: 32, y: 52, label: "MC" },
      { index: 6, x: 50, y: 48, label: "MC" },
      { index: 7, x: 68, y: 52, label: "MC" },
      { index: 8, x: 90, y: 48, label: "ALD" },
      { index: 9, x: 38, y: 18, label: "AT" },
      { index: 10, x: 62, y: 18, label: "AT" },
    ],
  },
  {
    id: "5-3-2",
    name: "5-3-2",
    format: "11",
    slots: [
      { index: 0, x: 50, y: 90, label: "GB" },
      { index: 1, x: 8, y: 68, label: "DG" },
      { index: 2, x: 28, y: 74, label: "DC" },
      { index: 3, x: 50, y: 76, label: "DC" },
      { index: 4, x: 72, y: 74, label: "DC" },
      { index: 5, x: 92, y: 68, label: "DD" },
      { index: 6, x: 28, y: 48, label: "MC" },
      { index: 7, x: 50, y: 50, label: "MC" },
      { index: 8, x: 72, y: 48, label: "MC" },
      { index: 9, x: 38, y: 20, label: "AT" },
      { index: 10, x: 62, y: 20, label: "AT" },
    ],
  },
];

/** Formations futsal / foot à 5 (GB + 4 joueurs de champ). */
export const FORMATIONS_5: FormationDef[] = [
  {
    id: "1-2-1",
    name: "1-2-1",
    format: "5",
    slots: [
      { index: 0, x: 50, y: 88, label: "GB" },
      { index: 1, x: 50, y: 68, label: "FIX" },
      { index: 2, x: 22, y: 42, label: "AIL" },
      { index: 3, x: 78, y: 42, label: "AIL" },
      { index: 4, x: 50, y: 18, label: "PIV" },
    ],
  },
  {
    id: "2-2",
    name: "2-2",
    format: "5",
    slots: [
      { index: 0, x: 50, y: 88, label: "GB" },
      { index: 1, x: 28, y: 62, label: "DEF" },
      { index: 2, x: 72, y: 62, label: "DEF" },
      { index: 3, x: 28, y: 28, label: "ATT" },
      { index: 4, x: 72, y: 28, label: "ATT" },
    ],
  },
  {
    id: "1-1-2",
    name: "1-1-2",
    format: "5",
    slots: [
      { index: 0, x: 50, y: 88, label: "GB" },
      { index: 1, x: 50, y: 65, label: "FIX" },
      { index: 2, x: 50, y: 42, label: "MOC" },
      { index: 3, x: 28, y: 18, label: "ATT" },
      { index: 4, x: 72, y: 18, label: "ATT" },
    ],
  },
  {
    id: "3-1",
    name: "3-1",
    format: "5",
    slots: [
      { index: 0, x: 50, y: 88, label: "GB" },
      { index: 1, x: 20, y: 58, label: "DEF" },
      { index: 2, x: 50, y: 62, label: "FIX" },
      { index: 3, x: 80, y: 58, label: "DEF" },
      { index: 4, x: 50, y: 20, label: "PIV" },
    ],
  },
];

export const FORMATIONS: FormationDef[] = [...FORMATIONS_11, ...FORMATIONS_5];

export const MAX_SUBSTITUTES_11 = 5;
export const MAX_SUBSTITUTES_5 = 3;

export function getFormationsForFormat(format: MatchFormat): FormationDef[] {
  return format === "5" ? FORMATIONS_5 : FORMATIONS_11;
}

export function getDefaultFormationId(format: MatchFormat): string {
  return format === "5" ? "1-2-1" : "4-3-3";
}

export function getMaxStarters(format: MatchFormat): number {
  return format === "5" ? 5 : 11;
}

/** Minimum de titulaires pour lancer un match */
export function getMinStarters(format: MatchFormat): number {
  return format === "5" ? 3 : 9;
}

export function getMaxSubstitutes(format: MatchFormat): number {
  return format === "5" ? MAX_SUBSTITUTES_5 : MAX_SUBSTITUTES_11;
}

/** @deprecated use getMaxSubstitutes */
export const MAX_SUBSTITUTES = MAX_SUBSTITUTES_11;

export function getFormation(
  id: string,
  format: MatchFormat = "11",
): FormationDef {
  const list = getFormationsForFormat(format);
  return list.find((f) => f.id === id) ?? list[0];
}
