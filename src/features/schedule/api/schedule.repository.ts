import type {
  Appointment,
  AppointmentStatus,
  Chair,
  ID,
  LocalDate,
  Patient,
  ScheduleBlock,
  User,
} from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { DEMO_CHAIRS, sharedDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import { canManageAppointment, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  canRecordArrival,
  canRescheduleAppointment,
  canTransitionAppointmentStatus,
  expandScheduleBlocksForRange,
  findScheduleConflict,
  isOccupyingStatus,
} from "@/features/schedule/lib/schedule-rules";
import { utcIsoToLocalParts } from "@/features/schedule/lib/schedule-time";
import {
  appointmentCreateInputSchema,
  appointmentRescheduleInputSchema,
  type AppointmentCreateInput,
  type AppointmentRescheduleInput,
} from "@/features/schedule/schemas/appointment.schema";
import {
  scheduleBlockCreateInputSchema,
  type ScheduleBlockCreateInput,
} from "@/features/schedule/schemas/schedule-block.schema";

export { DEMO_CHAIRS };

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

export interface ScheduleBlockListParams {
  fromDate?: LocalDate;
  toDate?: LocalDate;
  includeInactive?: boolean;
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
  listBlocks(actor: ScheduleActor, params?: ScheduleBlockListParams): Promise<ScheduleBlock[]>;
  createBlock(actor: ScheduleActor, input: ScheduleBlockCreateInput): Promise<ScheduleBlock>;
  deactivateBlock(actor: ScheduleActor, id: ID): Promise<ScheduleBlock>;
}

function cloneAppointment(appointment: Appointment): Appointment {
  return { ...appointment };
}

function cloneScheduleBlock(block: ScheduleBlock): ScheduleBlock {
  return { ...block };
}

function generateUuid(prefix = "apt"): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryScheduleRepositoryOptions {
  initialAppointments?: Appointment[];
  initialBlocks?: ScheduleBlock[];
  chairs?: Chair[];
  users?: User[];
  getPatientById?: (actor: ScheduleActor, patientId: ID) => Promise<Patient | null>;
  nowProvider?: () => Date;
  simulatedAsyncDelayMs?: number;
}

export class InMemoryScheduleRepository implements ScheduleRepository {
  private records: Appointment[];
  private blocks: ScheduleBlock[];
  private readonly injectedChairs: Chair[] | null;
  private readonly injectedUsers: User[] | null;
  private readonly getPatientById: (actor: ScheduleActor, patientId: ID) => Promise<Patient | null>;
  private readonly nowProvider: () => Date;
  private readonly simulatedAsyncDelayMs: number;
  private readonly clinicLocks = new Map<ID, Promise<void>>();

  constructor(options: InMemoryScheduleRepositoryOptions = {}) {
    this.records = (options.initialAppointments ?? []).map(cloneAppointment);
    this.blocks = (options.initialBlocks ?? []).map(cloneScheduleBlock);
    this.injectedChairs = options.chairs ? options.chairs.map((c) => ({ ...c })) : null;
    this.injectedUsers = options.users
      ? options.users.map((u) => ({ ...u, roles: [...u.roles] }))
      : null;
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

  private getDirectoryChairs(clinicId: ID): Chair[] {
    if (this.injectedChairs !== null) {
      return this.injectedChairs.filter((c) => c.clinic_id === clinicId);
    }
    return sharedDemoDirectoryStore.listChairs(clinicId);
  }

  private getChairTurnoverById(clinicId: ID): Map<ID, number> {
    return new Map(
      this.getDirectoryChairs(clinicId).map((chair) => [chair.id, chair.turnover_minutes ?? 0]),
    );
  }

  private getDirectoryUsers(clinicId: ID): User[] {
    if (this.injectedUsers !== null) {
      return this.injectedUsers.filter((u) => u.clinic_id === clinicId);
    }
    return sharedDemoDirectoryStore.listUsers(clinicId);
  }

  private assertValidDentist(clinicId: ID, dentistId: ID): User {
    const dentist = this.getDirectoryUsers(clinicId).find((u) => u.id === dentistId);
    if (!dentist) {
      throw new ValidationError("Dentista não encontrado nesta clínica.");
    }
    if (!dentist.active || !dentist.roles.includes("dentista") || !dentist.cro?.trim()) {
      throw new ValidationError("Dentista selecionado deve estar ativo e possuir CRO válido.");
    }
    return dentist;
  }

  private assertValidChair(clinicId: ID, chairId: ID): Chair {
    const chair = this.getDirectoryChairs(clinicId).find((c) => c.id === chairId);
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
    return this.getDirectoryChairs(actor.user.clinic_id)
      .filter((c) => c.active)
      .map((c) => ({ ...c }));
  }

  async listDentists(actor: ScheduleActor): Promise<User[]> {
    this.assertCanViewSchedule(actor);
    return this.getDirectoryUsers(actor.user.clinic_id)
      .filter((u) => u.active && u.roles.includes("dentista") && Boolean(u.cro?.trim()))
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
        {
          chairTurnoverById: this.getChairTurnoverById(clinicId),
          blocks: this.blocks,
        },
      );
      if (conflict.hasConflict) {
        throw new ConflictError(conflict.message ?? "Conflito de horário detectado.");
      }

      const nowIso = this.nowProvider().toISOString();
      const created: Appointment = {
        id: generateUuid("apt"),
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
        {
          chairTurnoverById: this.getChairTurnoverById(clinicId),
          blocks: this.blocks,
        },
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

  async listBlocks(
    actor: ScheduleActor,
    params?: ScheduleBlockListParams,
  ): Promise<ScheduleBlock[]> {
    this.assertCanViewSchedule(actor);
    const clinicId = actor.user.clinic_id;
    const includeInactive = params?.includeInactive === true;

    return this.blocks
      .filter((block) => {
        if (block.clinic_id !== clinicId) return false;
        if (!includeInactive && !block.active) return false;

        if (params?.fromDate && params?.toDate) {
          const probeBlock = includeInactive ? { ...block, active: true } : block;
          return (
            expandScheduleBlocksForRange([probeBlock], params.fromDate, params.toDate).length > 0
          );
        }

        const startDate = utcIsoToLocalParts(block.starts_at).date;
        const endDate = utcIsoToLocalParts(block.ends_at).date;

        if (params?.toDate && startDate > params.toDate) {
          return false;
        }
        if (params?.fromDate) {
          if (block.recurrence === "none" && endDate < params.fromDate) {
            return false;
          }
          if (
            block.recurrence !== "none" &&
            block.recurrence_until &&
            block.recurrence_until < params.fromDate
          ) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
      .map(cloneScheduleBlock);
  }

  async createBlock(actor: ScheduleActor, input: ScheduleBlockCreateInput): Promise<ScheduleBlock> {
    this.assertCanViewSchedule(actor);

    const parsed = scheduleBlockCreateInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do bloqueio de horário inválidos.",
      );
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    if (!hasPermission(actor.user, "schedule:manage_all")) {
      const canManageOwn =
        hasPermission(actor.user, "schedule:manage_own") &&
        Boolean(data.dentist_id) &&
        data.dentist_id === actor.user.id;
      if (!canManageOwn) {
        throw new ForbiddenError("Dentistas podem criar bloqueios apenas na própria agenda.");
      }
    }

    return this.withClinicTransaction(clinicId, async () => {
      if (data.dentist_id) {
        this.assertValidDentist(clinicId, data.dentist_id);
      }
      if (data.chair_id) {
        this.assertValidChair(clinicId, data.chair_id);
      }

      const nowIso = this.nowProvider().toISOString();
      const created: ScheduleBlock = {
        id: generateUuid("blk"),
        clinic_id: clinicId,
        created_by: actor.user.id,
        dentist_id: data.dentist_id,
        chair_id: data.chair_id,
        title: data.title,
        notes: data.notes,
        starts_at: data.starts_at,
        ends_at: data.ends_at,
        recurrence: data.recurrence,
        recurrence_until: data.recurrence === "none" ? undefined : data.recurrence_until,
        color_tone: data.color_tone,
        active: true,
        created_at: nowIso,
        updated_at: nowIso,
      };

      this.blocks.push(cloneScheduleBlock(created));
      return cloneScheduleBlock(created);
    });
  }

  async deactivateBlock(actor: ScheduleActor, id: ID): Promise<ScheduleBlock> {
    this.assertCanViewSchedule(actor);
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const index = this.blocks.findIndex((b) => b.id === id && b.clinic_id === clinicId);
      if (index === -1) {
        throw new NotFoundError("Bloqueio de horário não encontrado nesta clínica.");
      }

      const current = this.blocks[index];
      if (!hasPermission(actor.user, "schedule:manage_all")) {
        const canDeactivateOwn =
          hasPermission(actor.user, "schedule:manage_own") &&
          Boolean(current.dentist_id) &&
          current.dentist_id === actor.user.id;
        if (!canDeactivateOwn) {
          throw new ForbiddenError("Sem permissão para desativar este bloqueio de horário.");
        }
      }

      const updated: ScheduleBlock = {
        ...current,
        active: false,
        updated_at: this.nowProvider().toISOString(),
      };

      this.blocks[index] = cloneScheduleBlock(updated);
      return cloneScheduleBlock(updated);
    });
  }
}

export function createInMemoryScheduleRepository(
  options?: InMemoryScheduleRepositoryOptions,
): ScheduleRepository {
  return new InMemoryScheduleRepository(options);
}

export const scheduleRepository: ScheduleRepository = new InMemoryScheduleRepository();
