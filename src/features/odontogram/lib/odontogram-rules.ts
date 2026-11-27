import type {
  ID,
  ISODateTime,
  OdontogramRecord,
  OdontogramVisualState,
  ToothCondition,
  ToothFDI,
  ToothFace,
  TreatmentItem,
} from "@/shared/types/domain";
import { resolveFaceLabel } from "@/features/odontogram/lib/fdi";

export const FACE_SCOPED_CONDITIONS: readonly ToothCondition[] = ["cariado", "restaurado"] as const;

export const WHOLE_TOOTH_CONDITIONS: readonly ToothCondition[] = [
  "ausente",
  "implante",
  "canal_endodontia",
] as const;

export const ALL_TOOTH_CONDITIONS: readonly ToothCondition[] = [
  "higido",
  "cariado",
  "restaurado",
  "ausente",
  "canal_endodontia",
  "implante",
] as const;

export const ODONTOGRAM_VISUAL_META: Record<
  OdontogramVisualState,
  { label: string; shortCode: string; description: string }
> = {
  higido: {
    label: "Hígido",
    shortCode: "HG",
    description: "Estrutura sem lesão ou intervenção ativa.",
  },
  cariado: {
    label: "Cariado",
    shortCode: "CA",
    description: "Lesão cariosa ativa na(s) face(s) marcada(s).",
  },
  restaurado: {
    label: "Restaurado",
    shortCode: "RE",
    description: "Restauração presente na(s) face(s) marcada(s).",
  },
  ausente: {
    label: "Ausente",
    shortCode: "AU",
    description: "Elemento ausente na arcada (X).",
  },
  canal_endodontia: {
    label: "Canal / Endodontia",
    shortCode: "EN",
    description: "Tratamento endodôntico no dente inteiro (traço radicular).",
  },
  implante: {
    label: "Implante",
    shortCode: "IM",
    description: "Implante osseointegrado no dente inteiro.",
  },
  procedimento_planejado: {
    label: "Procedimento planejado",
    shortCode: "PL",
    description: "Overlay de item enviado ao plano; não apaga o diagnóstico.",
  },
};

/** Typed handoff item emitted by "Adicionar ao plano" before Prompt 04 budget assembly. */
export type PreliminaryPlanItem = Pick<
  TreatmentItem,
  "odontogram_record_id" | "tooth_fdi" | "faces"
> & {
  id: ID;
  clinic_id: ID;
  patient_id: ID;
  source_state: ToothCondition;
  procedure_label: string;
  notes?: string;
  created_by: ID;
  created_at: ISODateTime;
};

export interface ReplacementOdontogramDraft {
  state: ToothCondition;
  faces: ToothFace[];
  whole_tooth: false;
  supersedes_id: ID;
  notes?: string;
}

/** Unified target slice for planned procedure overlays on `OdontogramCanvas`. */
export type PlannedOverlayTarget = Pick<PreliminaryPlanItem, "tooth_fdi" | "faces">;

export interface ToothVisualSummary {
  toothFdi: ToothFDI;
  activeRecords: OdontogramRecord[];
  wholeToothStates: ToothCondition[];
  faceStates: Partial<Record<ToothFace, ToothCondition[]>>;
  plannedWholeTooth: boolean;
  plannedFaces: ToothFace[];
  hasPlannedOverlay: boolean;
  visualStates: OdontogramVisualState[];
  accessibleSummary: string;
}

/** Return scope constraint per `ToothCondition` (OD-03). */
export function getConditionScopeRequirement(
  state: ToothCondition,
): "faces" | "whole_tooth" | "either" {
  if (FACE_SCOPED_CONDITIONS.includes(state)) return "faces";
  if (WHOLE_TOOTH_CONDITIONS.includes(state)) return "whole_tooth";
  return "either";
}

/** Validate `whole_tooth XOR faces` and condition scope requirements (OD-03 / 04-dados.md). */
export function validateOdontogramScope(
  state: ToothCondition,
  wholeTooth: boolean,
  faces: readonly ToothFace[],
): { valid: true } | { valid: false; error: string } {
  const uniqueFaces = Array.from(new Set(faces));
  const hasFaces = uniqueFaces.length > 0;

  if (wholeTooth && hasFaces) {
    return {
      valid: false,
      error: "Um registro não pode marcar dente inteiro e faces ao mesmo tempo.",
    };
  }
  if (!wholeTooth && !hasFaces) {
    return {
      valid: false,
      error: "Selecione o dente inteiro ou ao menos uma face.",
    };
  }

  const requirement = getConditionScopeRequirement(state);
  if (requirement === "faces" && wholeTooth) {
    return {
      valid: false,
      error: `A condição "${ODONTOGRAM_VISUAL_META[state].label}" exige ao menos uma face.`,
    };
  }
  if (requirement === "whole_tooth" && hasFaces) {
    return {
      valid: false,
      error: `A condição "${ODONTOGRAM_VISUAL_META[state].label}" aplica-se somente ao dente inteiro.`,
    };
  }

  return { valid: true };
}

/**
 * Determine which active findings on the same tooth must be closed (with optional partial-face split)
 * when adding a new clinical record (OD-04).
 * Canal + restauração coexist; restaurado closes cariado in matching faces; higido closes incompatible findings.
 */
export function planRecordTransitionsOnAdd(
  newInput: { state: ToothCondition; whole_tooth: boolean; faces: readonly ToothFace[] },
  activeRecordsForTooth: readonly OdontogramRecord[],
): {
  recordsToClose: OdontogramRecord[];
  replacementRecords: ReplacementOdontogramDraft[];
} {
  const recordsToClose: OdontogramRecord[] = [];
  const replacementRecords: ReplacementOdontogramDraft[] = [];
  const targetFaces = new Set(newInput.faces);

  const splitOrCloseByFaces = (existing: OdontogramRecord) => {
    if (existing.whole_tooth) {
      recordsToClose.push(existing);
      return;
    }
    const intersects = existing.faces.some((face) => targetFaces.has(face));
    if (!intersects) return;

    recordsToClose.push(existing);
    const remainingFaces = existing.faces.filter((face) => !targetFaces.has(face));
    if (remainingFaces.length > 0) {
      replacementRecords.push({
        state: existing.state,
        faces: remainingFaces,
        whole_tooth: false,
        supersedes_id: existing.id,
        notes: existing.notes,
      });
    }
  };

  for (const existing of activeRecordsForTooth) {
    if (!existing.active) continue;

    switch (newInput.state) {
      case "ausente":
      case "implante": {
        recordsToClose.push(existing);
        break;
      }
      case "higido": {
        if (newInput.whole_tooth) {
          recordsToClose.push(existing);
        } else if (
          existing.state === "ausente" ||
          existing.state === "implante" ||
          (existing.state === "higido" && existing.whole_tooth)
        ) {
          recordsToClose.push(existing);
        } else if (existing.state === "cariado" || existing.state === "restaurado") {
          splitOrCloseByFaces(existing);
        }
        break;
      }
      case "canal_endodontia": {
        // Coexists with restaurado & cariado; replaces ausente, implante, whole-tooth higido or prior canal
        if (
          existing.state === "ausente" ||
          existing.state === "implante" ||
          existing.state === "canal_endodontia" ||
          (existing.state === "higido" && existing.whole_tooth)
        ) {
          recordsToClose.push(existing);
        }
        break;
      }
      case "restaurado": {
        if (
          existing.state === "ausente" ||
          existing.state === "implante" ||
          (existing.state === "higido" && existing.whole_tooth)
        ) {
          recordsToClose.push(existing);
        } else if (
          existing.state === "cariado" ||
          existing.state === "restaurado" ||
          existing.state === "higido"
        ) {
          splitOrCloseByFaces(existing);
        }
        break;
      }
      case "cariado": {
        if (
          existing.state === "ausente" ||
          existing.state === "implante" ||
          (existing.state === "higido" && existing.whole_tooth)
        ) {
          recordsToClose.push(existing);
        } else if (existing.state === "cariado" || existing.state === "higido") {
          splitOrCloseByFaces(existing);
        }
        break;
      }
    }
  }

  return { recordsToClose, replacementRecords };
}

/** Suggest a default procedure label when sending a finding/tooth to the preliminary plan. */
export function defaultProcedureLabelForRecord(
  state: ToothCondition,
  toothFdi: ToothFDI,
  faces: readonly ToothFace[],
): string {
  const faceText =
    faces.length > 0 ? ` (${faces.map((f) => resolveFaceLabel(toothFdi, f).code).join(", ")})` : "";

  switch (state) {
    case "cariado":
      return `Restauração dente ${toothFdi}${faceText}`;
    case "canal_endodontia":
      return `Retratamento / controle endodôntico dente ${toothFdi}`;
    case "ausente":
      return `Reabilitação protética / implante região ${toothFdi}`;
    case "restaurado":
      return `Revisão / substituição de restauração dente ${toothFdi}${faceText}`;
    case "implante":
      return `Prótese sobre implante dente ${toothFdi}`;
    case "higido":
      return `Profilaxia / selante dente ${toothFdi}${faceText}`;
  }
}

/**
 * Derive visual state + accessibility text for a single tooth from active records and planned overlay (OD-05).
 */
export function resolveToothVisualSummary(
  toothFdi: ToothFDI,
  records: readonly OdontogramRecord[],
  preliminaryPlanItems: readonly PlannedOverlayTarget[],
): ToothVisualSummary {
  const activeRecords = records.filter((r) => r.tooth_fdi === toothFdi && r.active);
  const wholeToothStates: ToothCondition[] = [];
  const faceStates: Partial<Record<ToothFace, ToothCondition[]>> = {};
  const visualSet = new Set<OdontogramVisualState>();

  for (const record of activeRecords) {
    visualSet.add(record.state);
    if (record.whole_tooth) {
      if (!wholeToothStates.includes(record.state)) {
        wholeToothStates.push(record.state);
      }
    } else {
      for (const face of record.faces) {
        const list = faceStates[face] ?? [];
        if (!list.includes(record.state)) {
          list.push(record.state);
        }
        faceStates[face] = list;
      }
    }
  }

  const plannedForTooth = preliminaryPlanItems.filter((item) => item.tooth_fdi === toothFdi);
  const plannedFacesSet = new Set<ToothFace>();
  let plannedWholeTooth = false;

  for (const item of plannedForTooth) {
    if (item.faces.length === 0) {
      plannedWholeTooth = true;
    } else {
      for (const face of item.faces) {
        plannedFacesSet.add(face);
      }
    }
  }

  const hasPlannedOverlay = plannedForTooth.length > 0;
  if (hasPlannedOverlay) {
    visualSet.add("procedimento_planejado");
  }

  const stateParts: string[] = [];
  for (const state of wholeToothStates) {
    stateParts.push(`${ODONTOGRAM_VISUAL_META[state].label} (dente inteiro)`);
  }
  for (const [face, states] of Object.entries(faceStates) as Array<[ToothFace, ToothCondition[]]>) {
    const faceCode = resolveFaceLabel(toothFdi, face).code;
    stateParts.push(
      `${states.map((s) => ODONTOGRAM_VISUAL_META[s].label).join(" + ")} face ${faceCode}`,
    );
  }
  if (hasPlannedOverlay) {
    stateParts.push(`${plannedForTooth.length} item(ns) planejado(s)`);
  }

  const accessibleSummary =
    stateParts.length > 0
      ? `Dente ${toothFdi}: ${stateParts.join("; ")}`
      : `Dente ${toothFdi}: sem achados registrados`;

  return {
    toothFdi,
    activeRecords,
    wholeToothStates,
    faceStates,
    plannedWholeTooth,
    plannedFaces: Array.from(plannedFacesSet),
    hasPlannedOverlay,
    visualStates: Array.from(visualSet),
    accessibleSummary,
  };
}
