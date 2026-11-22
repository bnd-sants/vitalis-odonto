import { isToothFDI, type ToothFDI, type ToothFace } from "@/shared/types/domain";

export type DentitionMode = "permanente" | "decidua" | "mista";

export const ALL_TOOTH_FACES: readonly ToothFace[] = ["V", "L/P", "M", "D", "O/I"] as const;

/** Assert and brand a valid FDI tooth code (11–48 or 51–85). */
export function assertToothFDI(code: string): ToothFDI {
  if (!isToothFDI(code)) {
    throw new RangeError(`Código dentário FDI inválido: "${code}".`);
  }
  return code;
}

const toFdiList = (codes: readonly string[]): readonly ToothFDI[] => codes.map(assertToothFDI);

export const UPPER_RIGHT_PERMANENT = toFdiList(["18", "17", "16", "15", "14", "13", "12", "11"]);

export const UPPER_LEFT_PERMANENT = toFdiList(["21", "22", "23", "24", "25", "26", "27", "28"]);

export const LOWER_RIGHT_PERMANENT = toFdiList(["48", "47", "46", "45", "44", "43", "42", "41"]);

export const LOWER_LEFT_PERMANENT = toFdiList(["31", "32", "33", "34", "35", "36", "37", "38"]);

export const UPPER_RIGHT_DECIDUOUS = toFdiList(["55", "54", "53", "52", "51"]);
export const UPPER_LEFT_DECIDUOUS = toFdiList(["61", "62", "63", "64", "65"]);
export const LOWER_RIGHT_DECIDUOUS = toFdiList(["85", "84", "83", "82", "81"]);
export const LOWER_LEFT_DECIDUOUS = toFdiList(["71", "72", "73", "74", "75"]);

export const ALL_PERMANENT_FDI: readonly ToothFDI[] = [
  ...UPPER_RIGHT_PERMANENT,
  ...UPPER_LEFT_PERMANENT,
  ...LOWER_RIGHT_PERMANENT,
  ...LOWER_LEFT_PERMANENT,
];

export const ALL_DECIDUOUS_FDI: readonly ToothFDI[] = [
  ...UPPER_RIGHT_DECIDUOUS,
  ...UPPER_LEFT_DECIDUOUS,
  ...LOWER_RIGHT_DECIDUOUS,
  ...LOWER_LEFT_DECIDUOUS,
];

export interface ToothMetadata {
  code: ToothFDI;
  quadrant: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  numberInQuadrant: number;
  dentition: "permanente" | "decidua";
  arch: "superior" | "inferior";
  side: "direito" | "esquerdo";
  isAnterior: boolean;
  name: string;
}

const PERMANENT_TOOTH_NAMES: Record<number, string> = {
  1: "Incisivo central",
  2: "Incisivo lateral",
  3: "Canino",
  4: "1º Pré-molar",
  5: "2º Pré-molar",
  6: "1º Molar",
  7: "2º Molar",
  8: "3º Molar",
};

const DECIDUOUS_TOOTH_NAMES: Record<number, string> = {
  1: "Incisivo central decíduo",
  2: "Incisivo lateral decíduo",
  3: "Canino decíduo",
  4: "1º Molar decíduo",
  5: "2º Molar decíduo",
};

/** Resolve anatomical metadata for a valid FDI tooth code. */
export function getToothMetadata(toothFdi: ToothFDI): ToothMetadata {
  const quadrant = Number(toothFdi[0]) as ToothMetadata["quadrant"];
  const numberInQuadrant = Number(toothFdi[1]);
  const dentition = quadrant <= 4 ? "permanente" : "decidua";
  const arch =
    quadrant === 1 || quadrant === 2 || quadrant === 5 || quadrant === 6 ? "superior" : "inferior";
  const side =
    quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8 ? "direito" : "esquerdo";
  const isAnterior = numberInQuadrant <= 3;

  const baseName =
    dentition === "permanente"
      ? PERMANENT_TOOTH_NAMES[numberInQuadrant]
      : DECIDUOUS_TOOTH_NAMES[numberInQuadrant];

  return {
    code: toothFdi,
    quadrant,
    numberInQuadrant,
    dentition,
    arch,
    side,
    isAnterior,
    name: `${baseName} ${arch} ${side}`,
  };
}

/**
 * Resolve persisted face (`V`, `L/P`, `M`, `D`, `O/I`) into anatomical UI label (OD-02):
 * - `L/P` -> `P` (Palatina) on upper quadrants (1/2/5/6), `L` (Lingual) on lower (3/4/7/8)
 * - `O/I` -> `I` (Incisal) on anterior teeth (1–3), `O` (Oclusal) on posterior teeth (4–8)
 */
export function resolveFaceLabel(
  toothFdi: ToothFDI,
  face: ToothFace,
): { code: "V" | "P" | "L" | "M" | "D" | "O" | "I"; fullName: string } {
  const meta = getToothMetadata(toothFdi);

  switch (face) {
    case "V":
      return { code: "V", fullName: "Vestibular" };
    case "M":
      return { code: "M", fullName: "Mesial" };
    case "D":
      return { code: "D", fullName: "Distal" };
    case "L/P":
      return meta.arch === "superior"
        ? { code: "P", fullName: "Palatina" }
        : { code: "L", fullName: "Lingual" };
    case "O/I":
      return meta.isAnterior
        ? { code: "I", fullName: "Incisal" }
        : { code: "O", fullName: "Oclusal" };
  }
}

/** Return 5-zone anatomical SVG layout mapping for a given FDI tooth. */
export function getToothFaceLayout(toothFdi: ToothFDI): {
  top: ToothFace;
  bottom: ToothFace;
  left: ToothFace;
  right: ToothFace;
  center: ToothFace;
} {
  const meta = getToothMetadata(toothFdi);
  return {
    top: meta.arch === "superior" ? "V" : "L/P",
    bottom: meta.arch === "superior" ? "L/P" : "V",
    left: meta.side === "direito" ? "D" : "M",
    right: meta.side === "direito" ? "M" : "D",
    center: "O/I",
  };
}

/** Suggest initial dentition display mode based on patient's derived age. */
export function getDefaultDentitionForAge(ageYears: number): DentitionMode {
  if (ageYears < 6) return "decidua";
  if (ageYears <= 12) return "mista";
  return "permanente";
}
