import type { Appointment, ClinicalEvolution, ID, Patient, User } from "@/shared/types/domain";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { DEMO_CLINIC, DEMO_USERS, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import { scheduleRepository } from "@/features/schedule";
import {
  evolutionInputSchema,
  type EvolutionCreateInput,
} from "@/features/clinical/evolutions/schemas/evolution.schema";

export interface EvolutionActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface EvolutionsRepository {
  listByPatient(actor: EvolutionActor, patientId: ID): Promise<ClinicalEvolution[]>;
  createEvolution(
    actor: EvolutionActor,
    patientId: ID,
    input: EvolutionCreateInput,
  ): Promise<ClinicalEvolution>;
  createAddendum(
    actor: EvolutionActor,
    patientId: ID,
    supersedesId: ID,
    input: EvolutionCreateInput,
  ): Promise<ClinicalEvolution>;
}

const FICTITIOUS_DEMO_EVOLUTIONS: ClinicalEvolution[] = [
  {
    id: "77777777-7777-4777-8777-777777777701",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    author_id: DEMO_USERS[0].id,
    subjective: "Paciente relata leve sensibilidade à mastigação no quadrante superior direito.",
    objective:
      "Elemento 16 com restauração oclusal íntegra; teste térmico negativo após endodontia.",
    assessment: "Evolução pós-endodôntica satisfatória, sem sinais de infecção ativa.",
    plan: "Acompanhar em retorno clínico e avaliar necessidade de reforço oclusal no odontograma.",
    created_at: "2026-02-15T11:00:00.000Z",
  },
];

function cloneEvolution(item: ClinicalEvolution): ClinicalEvolution {
  return { ...item };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `evo-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryEvolutionsRepositoryOptions {
  initialEvolutions?: ClinicalEvolution[];
  getPatientById?: (actor: EvolutionActor, patientId: ID) => Promise<Patient | null>;
  getAppointmentById?: (actor: EvolutionActor, appointmentId: ID) => Promise<Appointment | null>;
  nowProvider?: () => Date;
}

export class InMemoryEvolutionsRepository implements EvolutionsRepository {
  private records: ClinicalEvolution[];
  private readonly getPatientById: (
    actor: EvolutionActor,
    patientId: ID,
  ) => Promise<Patient | null>;
  private readonly getAppointmentById: (
    actor: EvolutionActor,
    appointmentId: ID,
  ) => Promise<Appointment | null>;
  private readonly nowProvider: () => Date;

  constructor(options: InMemoryEvolutionsRepositoryOptions = {}) {
    this.records = (options.initialEvolutions ?? FICTITIOUS_DEMO_EVOLUTIONS).map(cloneEvolution);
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
    this.getAppointmentById =
      options.getAppointmentById ??
      (async (actor, appointmentId) => {
        const list = await scheduleRepository.listAppointments({ user: actor.user });
        return list.find((a) => a.id === appointmentId) ?? null;
      });
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  private assertClinicalAccess(actor: EvolutionActor): void {
    if (!hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError("Apenas dentistas ativos com CRO acessam evoluções clínicas.");
    }
  }

  private async assertValidAppointment(
    actor: EvolutionActor,
    patientId: ID,
    appointmentId?: ID,
  ): Promise<void> {
    if (!appointmentId) {
      return;
    }
    const clinicId = actor.user.clinic_id;
    const appointment = await this.getAppointmentById(actor, appointmentId);
    if (
      !appointment ||
      appointment.clinic_id !== clinicId ||
      appointment.patient_id !== patientId
    ) {
      throw new ValidationError(
        "Agendamento vinculado não pertence a este paciente ou à mesma clínica.",
      );
    }
  }

  async listByPatient(actor: EvolutionActor, patientId: ID): Promise<ClinicalEvolution[]> {
    this.assertClinicalAccess(actor);
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    return this.records
      .filter((e) => e.clinic_id === actor.user.clinic_id && e.patient_id === patientId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map(cloneEvolution);
  }

  async createEvolution(
    actor: EvolutionActor,
    patientId: ID,
    input: EvolutionCreateInput,
  ): Promise<ClinicalEvolution> {
    this.assertClinicalAccess(actor);

    const parsed = evolutionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados de evolução inválidos.");
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== clinicId) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    await this.assertValidAppointment(actor, patientId, data.appointment_id);

    const created: ClinicalEvolution = {
      id: generateUuid(),
      clinic_id: clinicId,
      patient_id: patientId,
      appointment_id: data.appointment_id,
      author_id: actor.user.id,
      subjective: data.subjective,
      objective: data.objective,
      assessment: data.assessment,
      plan: data.plan,
      created_at: this.nowProvider().toISOString(),
    };

    this.records.push(cloneEvolution(created));
    return cloneEvolution(created);
  }

  async createAddendum(
    actor: EvolutionActor,
    patientId: ID,
    supersedesId: ID,
    input: EvolutionCreateInput,
  ): Promise<ClinicalEvolution> {
    this.assertClinicalAccess(actor);

    const parsed = evolutionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do adendo inválidos.");
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    const original = this.records.find(
      (e) => e.id === supersedesId && e.clinic_id === clinicId && e.patient_id === patientId,
    );
    if (!original) {
      throw new NotFoundError("Evolução original não encontrada para criação de adendo.");
    }

    const appointmentId = data.appointment_id ?? original.appointment_id;
    await this.assertValidAppointment(actor, patientId, appointmentId);

    const addendum: ClinicalEvolution = {
      id: generateUuid(),
      clinic_id: clinicId,
      patient_id: patientId,
      appointment_id: appointmentId,
      author_id: actor.user.id,
      subjective: data.subjective,
      objective: data.objective,
      assessment: data.assessment,
      plan: data.plan,
      supersedes_id: original.id,
      created_at: this.nowProvider().toISOString(),
    };

    this.records.push(cloneEvolution(addendum));
    return cloneEvolution(addendum);
  }
}

export function createInMemoryEvolutionsRepository(
  options?: InMemoryEvolutionsRepositoryOptions,
): EvolutionsRepository {
  return new InMemoryEvolutionsRepository(options);
}

export const evolutionsRepository: EvolutionsRepository = new InMemoryEvolutionsRepository();
