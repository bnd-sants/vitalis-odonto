import type {
  Appointment,
  AppointmentStatus,
  Chair,
  ID,
  LocalDate,
  Patient,
  User,
} from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { getTodayLocalDate } from "@/shared/lib/date";
import { DEMO_CLINIC, DEMO_USERS, canManageAppointment, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  canRecordArrival,
  canRescheduleAppointment,
  canTransitionAppointmentStatus,
  findScheduleConflict,
  isOccupyingStatus,
} from "@/features/schedule/lib/schedule-rules";
import {
  addDaysToLocalDate,
  localDateTimeToUtcIso,
  utcIsoToLocalParts,
} from "@/features/schedule/lib/schedule-time";
import {
  appointmentCreateInputSchema,
  appointmentRescheduleInputSchema,
  type AppointmentCreateInput,
  type AppointmentRescheduleInput,
} from "@/features/schedule/schemas/appointment.schema";

export interface ScheduleActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface ScheduleListParams {
  fromDate?: LocalDate;
  toDate?: LocalDate;
  dentistId?: ID;
  chairId?: ID;
  status?: AppointmentStatus | "occupying";
}

export interface ScheduleRepository {
  listChairs(actor: ScheduleActor): Promise<Chair[]>;
  listDentists(actor: ScheduleActor): Promise<User[]>;
  listAppointments(actor: ScheduleActor, params?: ScheduleListParams): Promise<Appointment[]>;
  createAppointment(actor: ScheduleActor, input: AppointmentCreateInput): Promise<Appointment>;
  rescheduleAppointment(
    actor: ScheduleActor,
    id: ID,
    input: AppointmentRescheduleInput,
  ): Promise<Appointment>;
  transitionStatus(
    actor: ScheduleActor,
    id: ID,
    nextStatus: AppointmentStatus,
  ): Promise<Appointment>;
  recordArrival(actor: ScheduleActor, id: ID): Promise<Appointment>;
  markWhatsAppClicked(actor: ScheduleActor, id: ID): Promise<Appointment>;
}

export const DEMO_CHAIRS: Chair[] = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    clinic_id: DEMO_CLINIC.id,
    name: "Cadeira 01 — Clínica Geral",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "44444444-4444-4444-8444-444444444402",
    clinic_id: DEMO_CLINIC.id,
    name: "Cadeira 02 — Endodontia",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "44444444-4444-4444-8444-444444444403",
    clinic_id: DEMO_CLINIC.id,
    name: "Cadeira 03 — Odontopediatria",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
];

export function createFictitiousDemoAppointments(
  baseDate: LocalDate = getTodayLocalDate(),
): Appointment[] {
  const tomorrow = addDaysToLocalDate(baseDate, 1);
  return [
    {
      id: "55555555-5555-4555-8555-555555555501",
      clinic_id: DEMO_CLINIC.id,
      created_by: DEMO_USERS[2].id,
      patient_id: "33333333-3333-4333-8333-333333333301",
      dentist_id: DEMO_USERS[0].id,
      chair_id: DEMO_CHAIRS[0].id,
      starts_at: localDateTimeToUtcIso(baseDate, "09:00"),
      ends_at: localDateTimeToUtcIso(baseDate, "09:30"),
      status: "confirmado",
      reason: "Avaliação inicial",
      created_at: "2026-02-20T12:00:00.000Z",
      updated_at: "2026-02-20T12:00:00.000Z",
    },
    {
      id: "55555555-5555-4555-8555-555555555502",
      clinic_id: DEMO_CLINIC.id,
      created_by: DEMO_USERS[2].id,
      patient_id: "33333333-3333-4333-8333-333333333302",
      dentist_id: DEMO_USERS[1].id,
      chair_id: DEMO_CHAIRS[2].id,
      starts_at: localDateTimeToUtcIso(baseDate, "10:00"),
      ends_at: localDateTimeToUtcIso(baseDate, "10:45"),
      status: "agendado",
      reason: "Consulta de retorno",
      created_at: "2026-02-20T13:00:00.000Z",
      updated_at: "2026-02-20T13:00:00.000Z",
    },
    {
      id: "55555555-5555-4555-8555-555555555503",
      clinic_id: DEMO_CLINIC.id,
      created_by: DEMO_USERS[2].id,
      patient_id: "33333333-3333-4333-8333-333333333303",
      dentist_id: DEMO_USERS[0].id,
      chair_id: DEMO_CHAIRS[0].id,
      starts_at: localDateTimeToUtcIso(baseDate, "14:00"),
      ends_at: localDateTimeToUtcIso(baseDate, "14:30"),
      status: "cancelado",
      reason: "Remarcado a pedido do paciente",
      created_at: "2026-02-19T16:00:00.000Z",
      updated_at: "2026-02-20T09:00:00.000Z",
    },
    {
      id: "55555555-5555-4555-8555-555555555504",
      clinic_id: DEMO_CLINIC.id,
      created_by: DEMO_USERS[0].id,
      patient_id: "33333333-3333-4333-8333-333333333301",
      dentist_id: DEMO_USERS[1].id,
      chair_id: DEMO_CHAIRS[1].id,
      starts_at: localDateTimeToUtcIso(tomorrow, "09:30"),
      ends_at: localDateTimeToUtcIso(tomorrow, "10:30"),
      status: "agendado",
      reason: "Atendimento programado",
      created_at: "2026-02-20T14:00:00.000Z",
      updated_at: "2026-02-20T14:00:00.000Z",
    },
  ];
}

function cloneAppointment(appointment: Appointment): Appointment {
  return { ...appointment };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `apt-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryScheduleRepositoryOptions {
  initialAppointments?: Appointment[];
  chairs?: Chair[];
  users?: User[];
  getPatientById?: (actor: ScheduleActor, patientId: ID) => Promise<Patient | null>;
  nowProvider?: () => Date;
  simulatedAsyncDelayMs?: number;
}

export class InMemoryScheduleRepository implements ScheduleRepository {
  private records: Appointment[];
  private readonly chairs: Chair[];
  private readonly users: User[];
  private readonly getPatientById: (actor: ScheduleActor, patientId: ID) => Promise<Patient | null>;
  private readonly nowProvider: () => Date;
  private readonly simulatedAsyncDelayMs: number;
  private readonly clinicLocks = new Map<ID, Promise<void>>();

  constructor(options: InMemoryScheduleRepositoryOptions = {}) {
    this.records = (options.initialAppointments ?? createFictitiousDemoAppointments()).map(
      cloneAppointment,
    );
    this.chairs = (options.chairs ?? DEMO_CHAIRS).map((c) => ({ ...c }));
    this.users = (options.users ?? DEMO_USERS).map((u) => ({ ...u, roles: [...u.roles] }));
    this.getPatientById =
      options.getPatientById ??
      ((actor, patientId) =>
        patientsRepository.getById(
          { userId: actor.user.id, clinicId: actor.user.clinic_id },
          patientId,
        ));
    this.nowProvider = options.nowProvider ?? (() => new Date());
    this.simulatedAsyncDelayMs = options.simulatedAsyncDelayMs ?? 0;
  }

  /** Serialize mutations per clinic_id to mimic PostgreSQL EXCLUDE USING gist atomicity. */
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
      if (this.simulatedAsyncDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.simulatedAsyncDelayMs));
      }
      return await task();
    } finally {
      release();
      if (this.clinicLocks.get(clinicId) === chained) {
        this.clinicLocks.delete(clinicId);
      }
    }
  }

  private assertCanViewSchedule(actor: ScheduleActor): void {
    if (!hasPermission(actor.user, "schedule:view")) {
      throw new ForbiddenError("Usuário sem permissão para acessar a agenda.");
    }
  }

  private assertValidDentist(clinicId: ID, dentistId: ID): User {
    const dentist = this.users.find((u) => u.id === dentistId && u.clinic_id === clinicId);
    if (!dentist) {
      throw new ValidationError("Dentista não encontrado nesta clínica.");
    }
    if (!dentist.active || !dentist.roles.includes("dentista") || !dentist.cro?.trim()) {
      throw new ValidationError("Dentista selecionado deve estar ativo e possuir CRO válido.");
    }
    return dentist;
  }

  private assertValidChair(clinicId: ID, chairId: ID): Chair {
    const chair = this.chairs.find((c) => c.id === chairId && c.clinic_id === clinicId);
    if (!chair) {
      throw new ValidationError("Cadeira não encontrada nesta clínica.");
    }
    if (!chair.active) {
      throw new ValidationError("Cadeira selecionada está inativa.");
    }
    return chair;
  }

  async listChairs(actor: ScheduleActor): Promise<Chair[]> {
    this.assertCanViewSchedule(actor);
    return this.chairs
      .filter((c) => c.clinic_id === actor.user.clinic_id && c.active)
      .map((c) => ({ ...c }));
  }

  async listDentists(actor: ScheduleActor): Promise<User[]> {
    this.assertCanViewSchedule(actor);
    return this.users
      .filter(
        (u) =>
          u.clinic_id === actor.user.clinic_id &&
          u.active &&
          u.roles.includes("dentista") &&
          Boolean(u.cro?.trim()),
      )
      .map((u) => ({ ...u, roles: [...u.roles] }));
  }

  async listAppointments(
    actor: ScheduleActor,
    params?: ScheduleListParams,
  ): Promise<Appointment[]> {
    this.assertCanViewSchedule(actor);

    return this.records
      .filter((appt) => {
        if (appt.clinic_id !== actor.user.clinic_id) return false;
        if (params?.dentistId && appt.dentist_id !== params.dentistId) return false;
        if (params?.chairId && appt.chair_id !== params.chairId) return false;

        if (params?.status === "occupying") {
          if (!isOccupyingStatus(appt.status)) return false;
        } else if (params?.status && appt.status !== params.status) {
          return false;
        }

        if (params?.fromDate || params?.toDate) {
          const localDate = utcIsoToLocalParts(appt.starts_at).date;
          if (params.fromDate && localDate < params.fromDate) return false;
          if (params.toDate && localDate > params.toDate) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
      .map(cloneAppointment);
  }

  async createAppointment(
    actor: ScheduleActor,
    input: AppointmentCreateInput,
  ): Promise<Appointment> {
    this.assertCanViewSchedule(actor);

    const parsed = appointmentCreateInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados de agendamento inválidos.",
      );
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    if (!canManageAppointment(actor.user, data.dentist_id)) {
      throw new ForbiddenError("Dentistas podem criar agendamentos apenas na própria agenda.");
    }

    return this.withClinicTransaction(clinicId, async () => {
      const patient = await this.getPatientById(actor, data.patient_id);
      if (!patient || patient.clinic_id !== clinicId) {
        throw new ValidationError("Paciente não encontrado nesta clínica.");
      }
      if (!patient.active) {
        throw new ValidationError("Não é possível agendar para paciente inativo.");
      }

      this.assertValidDentist(clinicId, data.dentist_id);
      this.assertValidChair(clinicId, data.chair_id);

      const conflict = findScheduleConflict(
        {
          clinic_id: clinicId,
          dentist_id: data.dentist_id,
          chair_id: data.chair_id,
          starts_at: data.starts_at,
          ends_at: data.ends_at,
        },
        this.records,
      );
      if (conflict.hasConflict) {
        throw new ConflictError(conflict.message ?? "Conflito de horário detectado.");
      }

      const nowIso = this.nowProvider().toISOString();
      const created: Appointment = {
        id: generateUuid(),
        clinic_id: clinicId,
        created_by: actor.user.id,
        patient_id: data.patient_id,
        dentist_id: data.dentist_id,
        chair_id: data.chair_id,
        starts_at: data.starts_at,
        ends_at: data.ends_at,
        status: "agendado",
        reason: data.reason,
        notes: data.notes,
        created_at: nowIso,
        updated_at: nowIso,
      };

      this.records.push(cloneAppointment(created));
      return cloneAppointment(created);
    });
  }

  async rescheduleAppointment(
    actor: ScheduleActor,
    id: ID,
    input: AppointmentRescheduleInput,
  ): Promise<Appointment> {
    this.assertCanViewSchedule(actor);

    const parsed = appointmentRescheduleInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados de remarcação inválidos.",
      );
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const index = this.records.findIndex((a) => a.id === id && a.clinic_id === clinicId);
      if (index === -1) {
        throw new NotFoundError("Agendamento não encontrado nesta clínica.");
      }

      const current = this.records[index];
      if (
        !canManageAppointment(actor.user, current.dentist_id) ||
        !canManageAppointment(actor.user, data.dentist_id)
      ) {
        throw new ForbiddenError("Sem permissão para remarcar este agendamento.");
      }

      if (!canRescheduleAppointment(current.status)) {
        throw new ValidationError(
          `Não é possível remarcar agendamento com status "${current.status}".`,
        );
      }

      this.assertValidDentist(clinicId, data.dentist_id);
      this.assertValidChair(clinicId, data.chair_id);

      const conflict = findScheduleConflict(
        {
          clinic_id: clinicId,
          dentist_id: data.dentist_id,
          chair_id: data.chair_id,
          starts_at: data.starts_at,
          ends_at: data.ends_at,
          excludeAppointmentId: id,
        },
        this.records,
      );
      if (conflict.hasConflict) {
        throw new ConflictError(conflict.message ?? "Conflito de horário detectado na remarcação.");
      }

      const updated: Appointment = {
        ...current,
        dentist_id: data.dentist_id,
        chair_id: data.chair_id,
        starts_at: data.starts_at,
        ends_at: data.ends_at,
        reason: data.reason,
        notes: data.notes,
        updated_at: this.nowProvider().toISOString(),
      };

      this.records[index] = cloneAppointment(updated);
      return cloneAppointment(updated);
    });
  }

  async transitionStatus(
    actor: ScheduleActor,
    id: ID,
    nextStatus: AppointmentStatus,
  ): Promise<Appointment> {
    this.assertCanViewSchedule(actor);
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const index = this.records.findIndex((a) => a.id === id && a.clinic_id === clinicId);
      if (index === -1) {
        throw new NotFoundError("Agendamento não encontrado nesta clínica.");
      }

      const current = this.records[index];
      if (!canManageAppointment(actor.user, current.dentist_id)) {
        throw new ForbiddenError("Sem permissão para alterar o status deste agendamento.");
      }

      if (!canTransitionAppointmentStatus(current.status, nextStatus)) {
        throw new ValidationError(
          `Transição de status inválida: "${current.status}" → "${nextStatus}".`,
        );
      }

      const now = this.nowProvider();
      if (nextStatus === "concluido" && new Date(current.starts_at).getTime() > now.getTime()) {
        throw new ValidationError("Não é possível concluir um agendamento futuro.");
      }

      const updated: Appointment = {
        ...current,
        status: nextStatus,
        updated_at: now.toISOString(),
      };

      this.records[index] = cloneAppointment(updated);
      return cloneAppointment(updated);
    });
  }

  async recordArrival(actor: ScheduleActor, id: ID): Promise<Appointment> {
    this.assertCanViewSchedule(actor);
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const index = this.records.findIndex((a) => a.id === id && a.clinic_id === clinicId);
      if (index === -1) {
        throw new NotFoundError("Agendamento não encontrado nesta clínica.");
      }

      const current = this.records[index];
      if (!canManageAppointment(actor.user, current.dentist_id)) {
        throw new ForbiddenError("Sem permissão para registrar chegada neste agendamento.");
      }

      if (!canRecordArrival(current)) {
        throw new ValidationError("Chegada só pode ser registrada uma vez em agendamentos ativos.");
      }

      const nowIso = this.nowProvider().toISOString();
      const updated: Appointment = {
        ...current,
        status: current.status === "agendado" ? "confirmado" : current.status,
        arrived_at: nowIso,
        updated_at: nowIso,
      };

      this.records[index] = cloneAppointment(updated);
      return cloneAppointment(updated);
    });
  }

  async markWhatsAppClicked(actor: ScheduleActor, id: ID): Promise<Appointment> {
    this.assertCanViewSchedule(actor);
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const index = this.records.findIndex((a) => a.id === id && a.clinic_id === clinicId);
      if (index === -1) {
        throw new NotFoundError("Agendamento não encontrado nesta clínica.");
      }

      const current = this.records[index];
      if (!canManageAppointment(actor.user, current.dentist_id)) {
        throw new ForbiddenError("Sem permissão para registrar contato neste agendamento.");
      }

      const nowIso = this.nowProvider().toISOString();
      const updated: Appointment = {
        ...current,
        whatsapp_clicked_at: nowIso,
        updated_at: nowIso,
      };

      this.records[index] = cloneAppointment(updated);
      return cloneAppointment(updated);
    });
  }
}

export function createInMemoryScheduleRepository(
  options?: InMemoryScheduleRepositoryOptions,
): ScheduleRepository {
  return new InMemoryScheduleRepository(options);
}

export const scheduleRepository: ScheduleRepository = new InMemoryScheduleRepository();
