import { describe, expect, it } from "vitest";
import type { OdontogramRecord, ToothFDI } from "@/shared/types/domain";
import {
  planRecordTransitionsOnAdd,
  resolveToothVisualSummary,
  validateOdontogramScope,
  type PreliminaryPlanItem,
} from "@/features/odontogram/lib/odontogram-rules";

function makeRecord(overrides: Partial<OdontogramRecord> = {}): OdontogramRecord {
  return {
    id: "rec-1",
    clinic_id: "clinic-1",
    patient_id: "pat-1",
    created_by: "dent-1",
    tooth_fdi: "16" as ToothFDI,
    faces: [],
    whole_tooth: true,
    state: "canal_endodontia",
    active: true,
    created_at: "2026-11-22T10:00:00.000Z",
    ...overrides,
  };
}

describe("odontogram-rules (escopo, coexistência e overlay)", () => {
  it("valida escopo inteiro vs face sem estado ambíguo (OD-03)", () => {
    expect(validateOdontogramScope("cariado", false, ["O/I"]).valid).toBe(true);
    expect(validateOdontogramScope("cariado", true, []).valid).toBe(false);
    expect(validateOdontogramScope("cariado", false, ["O/I"]).valid).toBe(true);

    expect(validateOdontogramScope("canal_endodontia", true, []).valid).toBe(true);
    expect(validateOdontogramScope("canal_endodontia", false, ["O/I"]).valid).toBe(false);
    expect(validateOdontogramScope("ausente", false, ["V"]).valid).toBe(false);
    expect(validateOdontogramScope("implante", true, ["O/I"]).valid).toBe(false);

    expect(validateOdontogramScope("higido", true, []).valid).toBe(true);
    expect(validateOdontogramScope("higido", false, ["V"]).valid).toBe(true);
    expect(validateOdontogramScope("higido", false, []).valid).toBe(false);
  });

  it("permite coexistência de canal_endodontia e restaurado no mesmo dente", () => {
    const canal = makeRecord({
      id: "rec-canal",
      state: "canal_endodontia",
      whole_tooth: true,
      faces: [],
    });
    const plan = planRecordTransitionsOnAdd(
      { state: "restaurado", whole_tooth: false, faces: ["O/I"] },
      [canal],
    );
    expect(plan.recordsToClose).toHaveLength(0);

    const restored = makeRecord({
      id: "rec-rest",
      state: "restaurado",
      whole_tooth: false,
      faces: ["O/I"],
    });
    const summary = resolveToothVisualSummary("16" as ToothFDI, [canal, restored], []);
    expect(summary.wholeToothStates).toEqual(["canal_endodontia"]);
    expect(summary.faceStates["O/I"]).toEqual(["restaurado"]);
    expect(summary.visualStates).toContain("canal_endodontia");
    expect(summary.visualStates).toContain("restaurado");
  });

  it("encerra cariado nas faces restauradas e preserva faces restantes", () => {
    const cariesMO = makeRecord({
      id: "rec-caries",
      state: "cariado",
      whole_tooth: false,
      faces: ["M", "O/I"],
    });

    const plan = planRecordTransitionsOnAdd(
      { state: "restaurado", whole_tooth: false, faces: ["O/I"] },
      [cariesMO],
    );

    expect(plan.recordsToClose).toHaveLength(1);
    expect(plan.recordsToClose[0]?.id).toBe("rec-caries");
    expect(plan.replacementRecords).toEqual([
      {
        state: "cariado",
        faces: ["M"],
        whole_tooth: false,
        supersedes_id: "rec-caries",
        notes: undefined,
      },
    ]);
  });

  it("aplica procedimento_planejado como overlay sem apagar diagnóstico", () => {
    const caries = makeRecord({
      id: "rec-caries",
      tooth_fdi: "26" as ToothFDI,
      state: "cariado",
      whole_tooth: false,
      faces: ["M", "O/I"],
    });

    const planned: PreliminaryPlanItem = {
      id: "plan-1",
      clinic_id: "clinic-1",
      patient_id: "pat-1",
      odontogram_record_id: "rec-caries",
      tooth_fdi: "26" as ToothFDI,
      faces: ["M", "O/I"],
      source_state: "cariado",
      procedure_label: "Restauração dente 26 (M, O)",
      created_by: "dent-1",
      created_at: "2026-11-22T11:00:00.000Z",
    };

    const summary = resolveToothVisualSummary("26" as ToothFDI, [caries], [planned]);
    expect(summary.hasPlannedOverlay).toBe(true);
    expect(summary.visualStates).toContain("cariado");
    expect(summary.visualStates).toContain("procedimento_planejado");
    expect(summary.faceStates["M"]).toEqual(["cariado"]);
    expect(summary.plannedFaces).toEqual(["M", "O/I"]);
  });
});
