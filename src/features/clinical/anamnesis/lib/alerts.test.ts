import { describe, expect, it } from "vitest";
import type { Anamnesis } from "@/shared/types/domain";
import { deriveClinicalAlerts } from "@/features/clinical/anamnesis/lib/alerts";

function makeAnamnesis(overrides: Partial<Anamnesis> = {}): Anamnesis {
  return {
    id: "anam-1",
    clinic_id: "clinic-a",
    patient_id: "pat-1",
    author_id: "dent-1",
    version: 1,
    is_current: true,
    chief_complaint: "Avaliação geral",
    allergies: [],
    medications: [],
    hypertension: "nao",
    diabetes: "nao",
    uses_anticoagulants: "nao",
    pregnancy: "nao",
    created_at: "2026-11-22T10:00:00.000Z",
    ...overrides,
  };
}

describe("deriveClinicalAlerts (PR-01 / PR-02)", () => {
  it("indica pendência quando paciente ainda não possui anamnese", () => {
    const summary = deriveClinicalAlerts(null);
    expect(summary.hasAnamnesis).toBe(false);
    expect(summary.hasPendingCompletion).toBe(true);
    expect(summary.criticalAlerts).toHaveLength(0);
  });

  it("deriva alertas críticos de alergia ativa, condições sim e medicações ativas", () => {
    const summary = deriveClinicalAlerts(
      makeAnamnesis({
        version: 3,
        allergies: [
          { substance: "Penicilina", reaction: "Anafilaxia", active: true },
          { substance: "Dipirona", reaction: "Leve", active: false },
        ],
        medications: [{ name: "Varfarina", dosage: "5 mg", active: true }],
        hypertension: "sim",
        diabetes: "sim",
        uses_anticoagulants: "sim",
        pregnancy: "sim",
      }),
    );

    expect(summary.version).toBe(3);
    expect(summary.criticalAlerts.map((a) => a.category)).toEqual([
      "allergy",
      "anticoagulants",
      "pregnancy",
      "hypertension",
      "diabetes",
      "medication",
    ]);
    expect(summary.criticalAlerts[0]?.details).toEqual(["Penicilina — reação: Anafilaxia"]);
    expect(summary.hasPendingCompletion).toBe(false);
  });

  it("trata desconhecido ≠ nao gerando aviso de completude sem falso positivo clínico", () => {
    const summary = deriveClinicalAlerts(
      makeAnamnesis({
        hypertension: "desconhecido",
        diabetes: "nao",
        uses_anticoagulants: "desconhecido",
        pregnancy: "nao_se_aplica",
      }),
    );

    expect(summary.criticalAlerts).toHaveLength(0);
    expect(summary.hasPendingCompletion).toBe(true);
    expect(summary.unknownConditions.map((u) => u.field)).toEqual([
      "hypertension",
      "uses_anticoagulants",
    ]);
  });
});
