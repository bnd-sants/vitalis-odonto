import type { ID, Patient, PatientTagCode, UserRole } from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { hasPermission } from "@/features/auth";
import { patientInputSchema, type PatientInput } from "@/features/patients/schemas/patient.schema";

export interface RepositoryActor {
  userId: ID;
  clinicId: ID;
  roles: readonly UserRole[];
  cro?: string;
  active: boolean;
}

export interface PatientsListParams {
  search?: string;
  includeInactive?: boolean;
  tag?: PatientTagCode | "all";
}

export interface PatientsRepository {
  list(actor: RepositoryActor, params?: PatientsListParams): Promise<Patient[]>;
  getById(actor: RepositoryActor, id: ID): Promise<Patient | null>;
  create(actor: RepositoryActor, input: PatientInput): Promise<Patient>;
  update(actor: RepositoryActor, id: ID, input: PatientInput): Promise<Patient>;
}

function clonePatient(patient: Patient): Patient {
  return {
    ...patient,
    guardian: patient.guardian ? { ...patient.guardian } : undefined,
    tags: patient.tags ? [...patient.tags] : undefined,
  };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pat-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export class InMemoryPatientsRepository implements PatientsRepository {
  private records: Patient[];

  constructor(initial: Patient[] = []) {
    this.records = initial.map(clonePatient);
  }

  private assertPermission(
    actor: RepositoryActor,
    permission: "patients:read" | "patients:write",
  ): void {
    if (
      !hasPermission(
        { id: actor.userId, roles: actor.roles, cro: actor.cro, active: actor.active },
        permission,
      )
    ) {
      throw new ForbiddenError(
        "Usuário sem permissão ou inativo para operar cadastros de pacientes.",
      );
    }
  }

  async list(actor: RepositoryActor, params?: PatientsListParams): Promise<Patient[]> {
    this.assertPermission(actor, "patients:read");
    const search = params?.search?.trim().toLowerCase() ?? "";
    const digitsSearch = search.replace(/\D/g, "");
    const includeInactive = params?.includeInactive ?? false;
    const tagFilter = params?.tag && params.tag !== "all" ? params.tag : undefined;

    return this.records
      .filter((patient) => {
        if (patient.clinic_id !== actor.clinicId) {
          return false;
        }
        if (!includeInactive && !patient.active) {
          return false;
        }
        if (tagFilter && !(patient.tags?.includes(tagFilter) ?? false)) {
          return false;
        }
        if (!search) {
          return true;
        }

        const nameMatch = patient.full_name.toLowerCase().includes(search);
        const guardianMatch = patient.guardian?.full_name.toLowerCase().includes(search) ?? false;
        const cpfMatch = digitsSearch.length > 0 && (patient.cpf?.includes(digitsSearch) ?? false);
        const phoneMatch =
          digitsSearch.length > 0 &&
          (patient.phone_e164.includes(digitsSearch) ||
            (patient.guardian?.phone_e164.includes(digitsSearch) ?? false));

        return nameMatch || guardianMatch || cpfMatch || phoneMatch;
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"))
      .map(clonePatient);
  }

  async getById(actor: RepositoryActor, id: ID): Promise<Patient | null> {
    this.assertPermission(actor, "patients:read");
    const found = this.records.find((p) => p.id === id && p.clinic_id === actor.clinicId);
    return found ? clonePatient(found) : null;
  }

  async create(actor: RepositoryActor, input: PatientInput): Promise<Patient> {
    this.assertPermission(actor, "patients:write");
    const parsed = patientInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do paciente inválidos.");
    }

    const data = parsed.data;
    if (data.cpf) {
      const duplicate = this.records.find(
        (p) => p.clinic_id === actor.clinicId && p.cpf === data.cpf,
      );
      if (duplicate) {
        throw new ConflictError("Já existe um paciente cadastrado com este CPF nesta clínica.");
      }
    }

    const now = new Date().toISOString();
    const created: Patient = {
      id: generateUuid(),
      clinic_id: actor.clinicId,
      created_by: actor.userId,
      full_name: data.full_name,
      cpf: data.cpf,
      birth_date: data.birth_date,
      phone_e164: data.phone_e164,
      email: data.email,
      address: data.address,
      guardian: data.guardian,
      tags: data.tags,
      quick_notes: data.quick_notes,
      referral_source: data.referral_source,
      next_recall_date: data.next_recall_date,
      active: data.active,
      created_at: now,
      updated_at: now,
    };

    this.records.push(clonePatient(created));
    return clonePatient(created);
  }

  async update(actor: RepositoryActor, id: ID, input: PatientInput): Promise<Patient> {
    this.assertPermission(actor, "patients:write");
    const index = this.records.findIndex((p) => p.id === id && p.clinic_id === actor.clinicId);
    if (index === -1) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    const parsed = patientInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do paciente inválidos.");
    }

    const data = parsed.data;
    if (data.cpf) {
      const duplicate = this.records.find(
        (p) => p.clinic_id === actor.clinicId && p.cpf === data.cpf && p.id !== id,
      );
      if (duplicate) {
        throw new ConflictError("Já existe outro paciente cadastrado com este CPF nesta clínica.");
      }
    }

    const current = this.records[index];
    const updated: Patient = {
      ...current,
      full_name: data.full_name,
      cpf: data.cpf,
      birth_date: data.birth_date,
      phone_e164: data.phone_e164,
      email: data.email,
      address: data.address,
      guardian: data.guardian,
      tags: data.tags,
      quick_notes: data.quick_notes,
      referral_source: data.referral_source,
      next_recall_date: data.next_recall_date,
      active: data.active,
      updated_at: new Date().toISOString(),
    };

    this.records[index] = clonePatient(updated);
    return clonePatient(updated);
  }
}

export function createInMemoryPatientsRepository(initial?: Patient[]): PatientsRepository {
  return new InMemoryPatientsRepository(initial);
}

export const patientsRepository: PatientsRepository = new InMemoryPatientsRepository();
