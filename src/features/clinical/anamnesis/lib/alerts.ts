import type { Anamnesis } from "@/shared/types/domain";

export type ClinicalAlertSeverity = "critical" | "high" | "info";

export type ClinicalAlertCategory =
  "allergy" | "anticoagulants" | "hypertension" | "diabetes" | "pregnancy" | "medication";

export interface ClinicalAlertItem {
  id: string;
  category: ClinicalAlertCategory;
  severity: ClinicalAlertSeverity;
  label: string;
  details: string[];
}

export interface UnknownConditionItem {
  field: "hypertension" | "diabetes" | "uses_anticoagulants" | "pregnancy";
  label: string;
}

export interface ClinicalAlertSummary {
  hasAnamnesis: boolean;
  version: number | null;
  criticalAlerts: ClinicalAlertItem[];
  unknownConditions: UnknownConditionItem[];
  hasPendingCompletion: boolean;
}

const CONDITION_LABELS: Record<UnknownConditionItem["field"], string> = {
  hypertension: "Hipertensão",
  diabetes: "Diabetes",
  uses_anticoagulants: "Uso de anticoagulantes",
  pregnancy: "Gestação",
};

/**
 * Derive operational/clinical alerts strictly from the current (`is_current`) Anamnesis (PR-01 / PR-02).
 * Never duplicates alerts onto `Patient` and explicitly separates `desconhecido` from `nao`.
 */
export function deriveClinicalAlerts(
  anamnesis: Anamnesis | null | undefined,
): ClinicalAlertSummary {
  if (!anamnesis) {
    return {
      hasAnamnesis: false,
      version: null,
      criticalAlerts: [],
      unknownConditions: [],
      hasPendingCompletion: true,
    };
  }

  const criticalAlerts: ClinicalAlertItem[] = [];
  const activeAllergies = anamnesis.allergies.filter((a) => a.active);
  if (activeAllergies.length > 0) {
    criticalAlerts.push({
      id: "alert-allergy",
      category: "allergy",
      severity: "critical",
      label:
        activeAllergies.length === 1
          ? `Alergia: ${activeAllergies[0].substance}`
          : `${activeAllergies.length} alergias ativas`,
      details: activeAllergies.map((a) =>
        a.reaction ? `${a.substance} — reação: ${a.reaction}` : a.substance,
      ),
    });
  }

  if (anamnesis.uses_anticoagulants === "sim") {
    criticalAlerts.push({
      id: "alert-anticoagulants",
      category: "anticoagulants",
      severity: "critical",
      label: "Uso de anticoagulantes",
      details: ["Risco aumentado de sangramento em procedimentos invasivos."],
    });
  }

  if (anamnesis.pregnancy === "sim") {
    criticalAlerts.push({
      id: "alert-pregnancy",
      category: "pregnancy",
      severity: "high",
      label: "Gestante",
      details: ["Avaliar restrições anestésicas, medicamentosas e radiográficas."],
    });
  }

  if (anamnesis.hypertension === "sim") {
    criticalAlerts.push({
      id: "alert-hypertension",
      category: "hypertension",
      severity: "high",
      label: "Hipertensão",
      details: ["Monitorar pressão arterial e vasoconstritores anestésicos."],
    });
  }

  if (anamnesis.diabetes === "sim") {
    criticalAlerts.push({
      id: "alert-diabetes",
      category: "diabetes",
      severity: "high",
      label: "Diabetes",
      details: ["Considerar controle glicêmico, cicatrização e risco infeccioso."],
    });
  }

  const activeMedications = anamnesis.medications.filter((m) => m.active);
  if (activeMedications.length > 0) {
    criticalAlerts.push({
      id: "alert-medications",
      category: "medication",
      severity: "info",
      label:
        activeMedications.length === 1
          ? `Medicamento em uso: ${activeMedications[0].name}`
          : `${activeMedications.length} medicamentos em uso`,
      details: activeMedications.map((m) => (m.dosage ? `${m.name} (${m.dosage})` : m.name)),
    });
  }

  const unknownConditions: UnknownConditionItem[] = [];
  const checkUnknown = (field: UnknownConditionItem["field"], value: string) => {
    if (value === "desconhecido") {
      unknownConditions.push({ field, label: CONDITION_LABELS[field] });
    }
  };

  checkUnknown("hypertension", anamnesis.hypertension);
  checkUnknown("diabetes", anamnesis.diabetes);
  checkUnknown("uses_anticoagulants", anamnesis.uses_anticoagulants);
  checkUnknown("pregnancy", anamnesis.pregnancy);

  return {
    hasAnamnesis: true,
    version: anamnesis.version,
    criticalAlerts,
    unknownConditions,
    hasPendingCompletion: unknownConditions.length > 0,
  };
}
