import type { ProcedureDefinition, ToothCondition } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";

export const PROCEDURE_CATALOG: readonly ProcedureDefinition[] = [
  {
    code: "REST-RES",
    name: "Restauração em resina composta",
    default_price_cents: toCents(22000),
    default_duration_min: 45,
    requires_tooth: true,
    requires_faces: true,
  },
  {
    code: "ENDO-CAN",
    name: "Tratamento endodôntico (canal)",
    default_price_cents: toCents(68000),
    default_duration_min: 90,
    requires_tooth: true,
    requires_faces: false,
  },
  {
    code: "CIR-EXO",
    name: "Exodontia simples",
    default_price_cents: toCents(28000),
    default_duration_min: 45,
    requires_tooth: true,
    requires_faces: false,
  },
  {
    code: "IMP-UNI",
    name: "Implante dentário unitário",
    default_price_cents: toCents(240000),
    default_duration_min: 90,
    requires_tooth: true,
    requires_faces: false,
  },
  {
    code: "PROT-COR",
    name: "Coroa protética sobre dente/implante",
    default_price_cents: toCents(135000),
    default_duration_min: 60,
    requires_tooth: true,
    requires_faces: false,
  },
  {
    code: "PREV-SEL",
    name: "Aplicação de selante oclusal",
    default_price_cents: toCents(12000),
    default_duration_min: 30,
    requires_tooth: true,
    requires_faces: true,
  },
  {
    code: "PROF-LIMP",
    name: "Profilaxia e raspagem supragengival",
    default_price_cents: toCents(18000),
    default_duration_min: 45,
    requires_tooth: false,
    requires_faces: false,
  },
  {
    code: "DIAG-AVAL",
    name: "Avaliação clínica odontológica",
    default_price_cents: toCents(10000),
    default_duration_min: 30,
    requires_tooth: false,
    requires_faces: false,
  },
  {
    code: "EST-CLAR",
    name: "Clareamento dental em consultório",
    default_price_cents: toCents(75000),
    default_duration_min: 60,
    requires_tooth: false,
    requires_faces: false,
  },
];

export function findProcedureByCode(code: string): ProcedureDefinition | undefined {
  return PROCEDURE_CATALOG.find((item) => item.code === code);
}

export function suggestProcedureForCondition(state: ToothCondition): ProcedureDefinition {
  switch (state) {
    case "cariado":
    case "restaurado":
      return PROCEDURE_CATALOG[0]; // REST-RES
    case "canal_endodontia":
      return PROCEDURE_CATALOG[1]; // ENDO-CAN
    case "ausente":
      return PROCEDURE_CATALOG[3]; // IMP-UNI
    case "implante":
      return PROCEDURE_CATALOG[4]; // PROT-COR
    case "higido":
      return PROCEDURE_CATALOG[5]; // PREV-SEL
  }
}
