import type { Anamnesis, ID, Patient, User } from "@/shared/types/domain";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { DEMO_CLINIC, DEMO_USERS, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  deriveClinicalAlerts,
  type ClinicalAlertSummary,
} from "@/features/clinical/anamnesis/lib/alerts";
import {
  anamnesisInputSchema,
  type AnamnesisCreateInput,
} from "@/features/clinical/anamnesis/schemas/anamnesis.schema";

export interface AnamnesisActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface AnamnesisRepository {
  getCurrent(actor: AnamnesisActor, patientId: ID): Promise<Anamnesis | null>;
  getAlertSummary(actor: AnamnesisActor, patientId: ID): Promise<ClinicalAlertSummary>;
  listVersions(actor: AnamnesisActor, patientId: ID): Promise<Anamnesis[]>;
  createVersion(
    actor: AnamnesisActor,
    patientId: ID,
    input: AnamnesisCreateInput,
  ): Promise<Anamnesis>;
}

const FICTITIOUS_DEMO_ANAMNESES: Anamnesis[] = [
  {
    id: "66666666-6666-4666-8666-666666666601",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    author_id: DEMO_USERS[0].id,
    version: 1,
    is_current: false,
    chief_complaint: "Sensibilidade ao frio em molar superior direito.",
    allergies: [{ substance: "Penicilina", reaction: "Urticária", active: true }],
    medications: [],
    hypertension: "desconhecido",
    diabetes: "nao",
    uses_anticoagulants: "desconhecido",
    pregnancy: "nao",
    medical_history: "Histórico inicial preenchido na avaliação.",
    created_at: "2026-02-01T14:00:00.000Z",
  },
  {
    id: "66666666-6666-4666-8666-666666666602",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    author_id: DEMO_USERS[0].id,
    version: 2,
    is_current: true,
    chief_complaint: "Avaliação pós-endodontia e revisão de restauração em dente 16.",
    allergies: [{ substance: "Penicilina", reaction: "Urticária", active: true }],
    medications: [{ name: "Losartana", dosage: "50 mg/dia", active: true }],
    hypertension: "sim",
    diabetes: "nao",
    uses_anticoagulants: "desconhecido",
    pregnancy: "nao",
    medical_history: "Hipertensão controlada com acompanhamento médico.",
    dental_history: "Tratamento endodôntico prévio no elemento 16.",
    created_at: "2026-02-15T10:30:00.000Z",
  },
  {
    id: "66666666-6666-4666-8666-666666666603",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333302",
    author_id: DEMO_USERS[1].id,
    version: 1,
    is_current: true,
    chief_complaint: "Revisão preventiva semestral (odontopediatria).",
    allergies: [],
    medications: [],
    hypertension: "nao",
    diabetes: "nao",
    uses_anticoagulants: "nao",
    pregnancy: "nao_se_aplica",
    dental_history: "Responsável (Fernanda Matos) informa escovação supervisionada 2x ao dia.",
    created_at: "2026-02-10T16:00:00.000Z",
  },
];

function cloneAnamnesis(item: Anamnesis): Anamnesis {
  return {
    ...item,
    allergies: item.allergies.map((a) => ({ ...a })),
    medications: item.medications.map((m) => ({ ...m })),
  };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `anam-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryAnamnesisRepositoryOptions {
  initialAnamneses?: Anamnesis[];
  getPatientById?: (actor: AnamnesisActor, patientId: ID) => Promise<Patient | null>;
  nowProvider?: () => Date;
}

export class InMemoryAnamnesisRepository implements AnamnesisRepository {
  private records: Anamnesis[];
  private readonly getPatientById: (
    actor: AnamnesisActor,
    patientId: ID,
  ) => Promise<Patient | null>;
  private readonly nowProvider: () => Date;
  private readonly clinicLocks = new Map<ID, Promise<void>>();

  constructor(options: InMemoryAnamnesisRepositoryOptions = {}) {
    this.records = (options.initialAnamneses ?? FICTITIOUS_DEMO_ANAMNESES).map(cloneAnamnesis);
    this.getPatientById =
      options.getPatientById ??
      ((actor, patientId) =>
        patientsRepository.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          patientId,
        ));
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  private async withClinicTransaction<T>(clinicId: ID, task: () => Promise<T>): Promise<T> {
    const previous = this.clinicLocks.get(clinicId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => gate);
    this.clinicLocks.set(clinicId, chained);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.clinicLocks.get(clinicId) === chained) {
        this.clinicLocks.delete(clinicId);
      }
    }
  }

  async getCurrent(actor: AnamnesisActor, patientId: ID): Promise<Anamnesis | null> {
    if (!hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError(
        "Apenas dentistas ativos com CRO acessam a anamnese clínica completa.",
      );
    }
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    const current = this.records.find(
      (r) => r.clinic_id === actor.user.clinic_id && r.patient_id === patientId && r.is_current,
    );
    return current ? cloneAnamnesis(current) : null;
  }

  async getAlertSummary(actor: AnamnesisActor, patientId: ID): Promise<ClinicalAlertSummary> {
    if (!hasPermission(actor.user, "clinical:alerts_read")) {
      throw new ForbiddenError("Usuário sem permissão para ler alertas clínicos.");
    }
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    const current = this.records.find(
      (r) => r.clinic_id === actor.user.clinic_id && r.patient_id === patientId && r.is_current,
    );
    // Data minimization (P1-07): operational readers receive only alert summary DTO, never full Anamnesis.
    return deriveClinicalAlerts(current ?? null);
  }

  async listVersions(actor: AnamnesisActor, patientId: ID): Promise<Anamnesis[]> {
    if (!hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError("Apenas dentistas ativos com CRO acessam o histórico clínico.");
    }
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    return this.records
      .filter((r) => r.clinic_id === actor.user.clinic_id && r.patient_id === patientId)
      .sort((a, b) => b.version - a.version)
      .map(cloneAnamnesis);
  }

  async createVersion(
    actor: AnamnesisActor,
    patientId: ID,
    input: AnamnesisCreateInput,
  ): Promise<Anamnesis> {
    if (!hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError("Apenas dentistas ativos com CRO podem registrar anamnese.");
    }

    const parsed = anamnesisInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados de anamnese inválidos.");
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const patient = await this.getPatientById(actor, patientId);
      if (!patient || patient.clinic_id !== clinicId) {
        throw new NotFoundError("Paciente não encontrado nesta clínica.");
      }

      const existing = this.records.filter(
        (r) => r.clinic_id === clinicId && r.patient_id === patientId,
      );
      const nextVersion =
        existing.length === 0 ? 1 : Math.max(...existing.map((r) => r.version)) + 1;

      // Atomic swap of `is_current` preserving all prior versions intact (PR-04)
      for (const item of existing) {
        item.is_current = false;
      }

      const created: Anamnesis = {
        id: generateUuid(),
        clinic_id: clinicId,
        patient_id: patientId,
        author_id: actor.user.id,
        version: nextVersion,
        is_current: true,
        chief_complaint: data.chief_complaint,
        allergies: data.allergies.map((a) => ({ ...a })),
        medications: data.medications.map((m) => ({ ...m })),
        hypertension: data.hypertension,
        diabetes: data.diabetes,
        uses_anticoagulants: data.uses_anticoagulants,
        pregnancy: data.pregnancy,
        medical_history: data.medical_history,
        dental_history: data.dental_history,
        notes: data.notes,
        created_at: this.nowProvider().toISOString(),
      };

      this.records.push(cloneAnamnesis(created));
      return cloneAnamnesis(created);
    });
  }
}

export function createInMemoryAnamnesisRepository(
  options?: InMemoryAnamnesisRepositoryOptions,
): AnamnesisRepository {
  return new InMemoryAnamnesisRepository(options);
}

export const anamnesisRepository: AnamnesisRepository = new InMemoryAnamnesisRepository();
