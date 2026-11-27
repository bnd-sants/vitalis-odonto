import type { ID, Patient, UserRole } from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { DEMO_CLINIC, DEMO_USERS, hasPermission } from "@/features/auth";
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
}

export interface PatientsRepository {
  list(actor: RepositoryActor, params?: PatientsListParams): Promise<Patient[]>;
  getById(actor: RepositoryActor, id: ID): Promise<Patient | null>;
  create(actor: RepositoryActor, input: PatientInput): Promise<Patient>;
  update(actor: RepositoryActor, id: ID, input: PatientInput): Promise<Patient>;
}

const FICTITIOUS_DEMO_PATIENTS: Patient[] = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    clinic_id: DEMO_CLINIC.id,
    created_by: DEMO_USERS[2].id,
    full_name: "Mariana Figueiredo Nunes",
    cpf: "52998224725",
    birth_date: "1991-04-18",
    phone_e164: "+5591900000001",
    email: "mariana.nunes@exemplo.demo",
    address: "Av. Nazaré, 420 — Nazaré",
    active: true,
    created_at: "2026-02-01T13:15:00.000Z",
    updated_at: "2026-02-01T13:15:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    clinic_id: DEMO_CLINIC.id,
    created_by: DEMO_USERS[2].id,
    full_name: "Pedro Henrique Matos",
    birth_date: "2016-09-23",
    phone_e164: "+5591900000002",
    address: "Tv. Quintino Bocaiúva, 180 — Reduto",
    guardian: {
      full_name: "Fernanda Matos",
      relationship: "Mãe",
      phone_e164: "+5591900000003",
      cpf: "11144477735",
    },
    active: true,
    created_at: "2026-02-05T15:40:00.000Z",
    updated_at: "2026-02-05T15:40:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    clinic_id: DEMO_CLINIC.id,
    created_by: DEMO_USERS[0].id,
    full_name: "Carlos Eduardo Tavares",
    cpf: "71428793860",
    birth_date: "1978-11-02",
    phone_e164: "+5591900000004",
    email: "carlos.tavares@exemplo.demo",
    address: "Rua Boaventura da Silva, 910 — Umarizal",
    active: true,
    created_at: "2026-02-12T10:10:00.000Z",
    updated_at: "2026-02-12T10:10:00.000Z",
  },
];

function clonePatient(patient: Patient): Patient {
  return {
    ...patient,
    guardian: patient.guardian ? { ...patient.guardian } : undefined,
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

  constructor(initial: Patient[] = FICTITIOUS_DEMO_PATIENTS) {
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

    return this.records
      .filter((patient) => {
        if (patient.clinic_id !== actor.clinicId) {
          return false;
        }
        if (!includeInactive && !patient.active) {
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
