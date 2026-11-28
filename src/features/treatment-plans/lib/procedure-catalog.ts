import type { ID, ProcedureDefinition, ToothCondition } from "@/shared/types/domain";
import {
  DEFAULT_PROCEDURE_DEFINITIONS,
  sharedDemoCatalogStore,
  type CatalogProcedureRecord,
  type InMemoryDemoCatalogStore,
} from "@/shared/api/demo-catalog-store";

export const PROCEDURE_CATALOG: readonly ProcedureDefinition[] = DEFAULT_PROCEDURE_DEFINITIONS;

export function listClinicProcedures(
  clinicId: ID,
  includeInactive = false,
  catalogStore: InMemoryDemoCatalogStore = sharedDemoCatalogStore,
): CatalogProcedureRecord[] {
  return catalogStore.listProcedures(clinicId, includeInactive);
}

export function findProcedureByCode(
  code: string,
  clinicId?: ID,
  catalogStore: InMemoryDemoCatalogStore = sharedDemoCatalogStore,
): ProcedureDefinition | undefined {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return undefined;
  }
  if (clinicId) {
    return catalogStore.findByCode(clinicId, normalized);
  }
  return PROCEDURE_CATALOG.find((item) => item.code.toUpperCase() === normalized);
}

export function suggestProcedureForCondition(
  state: ToothCondition,
  clinicId?: ID,
  catalogStore: InMemoryDemoCatalogStore = sharedDemoCatalogStore,
): ProcedureDefinition {
  let code: string;
  switch (state) {
    case "cariado":
    case "restaurado":
      code = "REST-RES";
      break;
    case "canal_endodontia":
      code = "ENDO-CAN";
      break;
    case "ausente":
      code = "IMP-UNI";
      break;
    case "implante":
      code = "PROT-COR";
      break;
    case "higido":
      code = "PREV-SEL";
      break;
  }

  return (
    findProcedureByCode(code, clinicId, catalogStore) ??
    findProcedureByCode(code) ??
    PROCEDURE_CATALOG[0]
  );
}
