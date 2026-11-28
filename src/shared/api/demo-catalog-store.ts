import type { Cents, ID, ProcedureDefinition } from "@/shared/types/domain";
import {
  ConflictError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";
import { isValidCents, toCents } from "@/shared/lib/money";

export const DEMO_CATALOG_STORAGE_MODE = REPOSITORY_MODE;

export const DEFAULT_PROCEDURE_SPECIALTIES = [
  "Clínica Geral",
  "Dentística",
  "Endodontia",
  "Cirurgia",
  "Implantodontia",
  "Prótese",
  "Prevenção",
  "Estética",
  "Ortodontia",
  "Periodontia",
] as const;

export const DEFAULT_PROCEDURE_DEFINITIONS: readonly ProcedureDefinition[] = [
  {
    code: "REST-RES",
    name: "Restauração em resina composta",
    specialty: "Dentística",
    default_price_cents: toCents(22000),
    cost_cents: toCents(3500),
    default_duration_min: 45,
    requires_tooth: true,
    requires_faces: true,
    triggers_prosthesis_lab: false,
    active: true,
  },
  {
    code: "ENDO-CAN",
    name: "Tratamento endodôntico (canal)",
    specialty: "Endodontia",
    default_price_cents: toCents(68000),
    cost_cents: toCents(11000),
    default_duration_min: 90,
    requires_tooth: true,
    requires_faces: false,
    triggers_prosthesis_lab: false,
    active: true,
  },
  {
    code: "CIR-EXO",
    name: "Exodontia simples",
    specialty: "Cirurgia",
    default_price_cents: toCents(28000),
    cost_cents: toCents(4500),
    default_duration_min: 45,
    requires_tooth: true,
    requires_faces: false,
    triggers_prosthesis_lab: false,
    active: true,
  },
  {
    code: "IMP-UNI",
    name: "Implante dentário unitário",
    specialty: "Implantodontia",
    default_price_cents: toCents(240000),
    cost_cents: toCents(68000),
    default_duration_min: 90,
    requires_tooth: true,
    requires_faces: false,
    triggers_prosthesis_lab: true,
    active: true,
  },
  {
    code: "PROT-COR",
    name: "Coroa protética sobre dente/implante",
    specialty: "Prótese",
    default_price_cents: toCents(135000),
    cost_cents: toCents(42000),
    default_duration_min: 60,
    requires_tooth: true,
    requires_faces: false,
    triggers_prosthesis_lab: true,
    active: true,
  },
  {
    code: "PREV-SEL",
    name: "Aplicação de selante oclusal",
    specialty: "Prevenção",
    default_price_cents: toCents(12000),
    cost_cents: toCents(1800),
    default_duration_min: 30,
    requires_tooth: true,
    requires_faces: true,
    triggers_prosthesis_lab: false,
    active: true,
  },
  {
    code: "PROF-LIMP",
    name: "Profilaxia e raspagem supragengival",
    specialty: "Periodontia",
    default_price_cents: toCents(18000),
    cost_cents: toCents(2500),
    default_duration_min: 45,
    requires_tooth: false,
    requires_faces: false,
    triggers_prosthesis_lab: false,
    active: true,
  },
  {
    code: "DIAG-AVAL",
    name: "Avaliação clínica odontológica",
    specialty: "Clínica Geral",
    default_price_cents: toCents(10000),
    cost_cents: toCents(0),
    default_duration_min: 30,
    requires_tooth: false,
    requires_faces: false,
    triggers_prosthesis_lab: false,
    active: true,
  },
  {
    code: "EST-CLAR",
    name: "Clareamento dental em consultório",
    specialty: "Estética",
    default_price_cents: toCents(75000),
    cost_cents: toCents(14000),
    default_duration_min: 60,
    requires_tooth: false,
    requires_faces: false,
    triggers_prosthesis_lab: false,
    active: true,
  },
];

export interface CatalogProcedureRecord extends ProcedureDefinition {
  id: ID;
  clinic_id: ID;
  specialty: string;
  cost_cents: Cents;
  triggers_prosthesis_lab: boolean;
  active: boolean;
}

export interface CatalogProcedureWriteInput {
  code: string;
  name: string;
  specialty: string;
  default_price_cents: Cents;
  cost_cents: Cents;
  default_duration_min: number;
  requires_tooth: boolean;
  requires_faces: boolean;
  triggers_prosthesis_lab: boolean;
  active: boolean;
}

function cloneProcedure(proc: CatalogProcedureRecord): CatalogProcedureRecord {
  return { ...proc };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `proc-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function validateProcedureInput(input: CatalogProcedureWriteInput): void {
  if (input.code.trim().length < 2) {
    throw new ValidationError("Código do procedimento deve ter ao menos 2 caracteres.");
  }
  if (input.name.trim().length < 3) {
    throw new ValidationError("Nome do procedimento deve ter ao menos 3 caracteres.");
  }
  if (!isValidCents(input.default_price_cents) || input.default_price_cents <= 0) {
    throw new ValidationError("Preço padrão deve ser maior que zero em centavos.");
  }
  if (!isValidCents(input.cost_cents)) {
    throw new ValidationError("Custo do procedimento deve ser inteiro não negativo em centavos.");
  }
  if (
    !Number.isInteger(input.default_duration_min) ||
    input.default_duration_min < 15 ||
    input.default_duration_min > 240 ||
    input.default_duration_min % 15 !== 0
  ) {
    throw new ValidationError("Duração padrão deve estar entre 15 e 240 min em passos de 15 min.");
  }
}

export class InMemoryDemoCatalogStore {
  private readonly byClinic = new Map<ID, CatalogProcedureRecord[]>();

  private ensureClinicCatalog(clinicId: ID): CatalogProcedureRecord[] {
    let list = this.byClinic.get(clinicId);
    if (!list) {
      list = DEFAULT_PROCEDURE_DEFINITIONS.map((def, idx) => ({
        ...def,
        id: `proc-default-${idx + 1}`,
        clinic_id: clinicId,
        specialty: def.specialty ?? "Clínica Geral",
        cost_cents: def.cost_cents ?? toCents(0),
        triggers_prosthesis_lab: def.triggers_prosthesis_lab ?? false,
        active: def.active ?? true,
      }));
      this.byClinic.set(clinicId, list);
    }
    return list;
  }

  listProcedures(clinicId: ID, includeInactive = false): CatalogProcedureRecord[] {
    return this.ensureClinicCatalog(clinicId)
      .filter((item) => includeInactive || item.active)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map(cloneProcedure);
  }

  findByCode(clinicId: ID, code: string): CatalogProcedureRecord | undefined {
    const normalized = code.trim().toUpperCase();
    const found = this.ensureClinicCatalog(clinicId).find(
      (item) => item.code.toUpperCase() === normalized,
    );
    return found ? cloneProcedure(found) : undefined;
  }

  createProcedure(clinicId: ID, input: CatalogProcedureWriteInput): CatalogProcedureRecord {
    validateProcedureInput(input);
    const list = this.ensureClinicCatalog(clinicId);
    const normalizedCode = input.code.trim().toUpperCase();

    if (list.some((item) => item.code.toUpperCase() === normalizedCode)) {
      throw new ConflictError("Já existe um procedimento com este código nesta clínica.");
    }

    const created: CatalogProcedureRecord = {
      id: generateUuid(),
      clinic_id: clinicId,
      code: normalizedCode,
      name: input.name.trim(),
      specialty: input.specialty.trim() || "Clínica Geral",
      default_price_cents: input.default_price_cents,
      cost_cents: input.cost_cents,
      default_duration_min: input.default_duration_min,
      requires_tooth: input.requires_tooth,
      requires_faces: input.requires_tooth ? input.requires_faces : false,
      triggers_prosthesis_lab: input.triggers_prosthesis_lab,
      active: input.active,
    };

    list.push(cloneProcedure(created));
    return cloneProcedure(created);
  }

  updateProcedure(
    clinicId: ID,
    procedureId: ID,
    input: CatalogProcedureWriteInput,
  ): CatalogProcedureRecord {
    validateProcedureInput(input);
    const list = this.ensureClinicCatalog(clinicId);
    const idx = list.findIndex((item) => item.id === procedureId);
    if (idx === -1) {
      throw new NotFoundError("Procedimento não encontrado no catálogo desta clínica.");
    }

    const normalizedCode = input.code.trim().toUpperCase();
    if (
      list.some((item) => item.id !== procedureId && item.code.toUpperCase() === normalizedCode)
    ) {
      throw new ConflictError("Outro procedimento desta clínica já utiliza este código.");
    }

    const updated: CatalogProcedureRecord = {
      ...list[idx],
      code: normalizedCode,
      name: input.name.trim(),
      specialty: input.specialty.trim() || "Clínica Geral",
      default_price_cents: input.default_price_cents,
      cost_cents: input.cost_cents,
      default_duration_min: input.default_duration_min,
      requires_tooth: input.requires_tooth,
      requires_faces: input.requires_tooth ? input.requires_faces : false,
      triggers_prosthesis_lab: input.triggers_prosthesis_lab,
      active: input.active,
    };

    list[idx] = cloneProcedure(updated);
    return cloneProcedure(updated);
  }
}

export function createDemoCatalogStore(): InMemoryDemoCatalogStore {
  return new InMemoryDemoCatalogStore();
}

export const sharedDemoCatalogStore = new InMemoryDemoCatalogStore();
