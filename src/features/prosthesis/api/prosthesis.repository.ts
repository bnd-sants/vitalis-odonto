import type {
  ID,
  Patient,
  ProsthesisOrder,
  ProsthesisOrderStatus,
  User,
} from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { sharedDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import { hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  prosthesisOrderInputSchema,
  prosthesisOrderStatusSchema,
  type ProsthesisOrderInput,
} from "@/features/prosthesis/schemas/prosthesis.schema";

export interface ProsthesisActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface ProsthesisListParams {
  includeInactive?: boolean;
  status?: ProsthesisOrderStatus;
  patientId?: ID;
  dentistId?: ID;
  laboratory?: string;
}

export interface ProsthesisRepository {
  listOrders(actor: ProsthesisActor, params?: ProsthesisListParams): Promise<ProsthesisOrder[]>;
  getById(actor: ProsthesisActor, id: ID): Promise<ProsthesisOrder | null>;
  createOrder(actor: ProsthesisActor, input: ProsthesisOrderInput): Promise<ProsthesisOrder>;
  updateOrder(
    actor: ProsthesisActor,
    id: ID,
    input: ProsthesisOrderInput,
  ): Promise<ProsthesisOrder>;
  transitionStatus(
    actor: ProsthesisActor,
    id: ID,
    nextStatus: ProsthesisOrderStatus,
  ): Promise<ProsthesisOrder>;
  archiveOrder(actor: ProsthesisActor, id: ID): Promise<ProsthesisOrder>;
}

export interface InMemoryProsthesisRepositoryOptions {
  initialOrders?: ProsthesisOrder[];
  users?: User[];
  getPatientById?: (actor: ProsthesisActor, patientId: ID) => Promise<Patient | null>;
  nowProvider?: () => Date;
}

function cloneOrder(order: ProsthesisOrder): ProsthesisOrder {
  return { ...order };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pros-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

/**
 * In-memory DEMO repository for prosthesis / dental lab orders.
 * Starts strictly empty (`[]`), enforces `clinic_id` isolation, RBAC (`prosthesis:access`),
 * same-clinic patient & dentist checks, stage timestamps, and soft archiving (`active = false`).
 */
export class InMemoryProsthesisRepository implements ProsthesisRepository {
  private orders: ProsthesisOrder[];
  private readonly injectedUsers: User[] | null;
  private readonly getPatientById: (
    actor: ProsthesisActor,
    patientId: ID,
  ) => Promise<Patient | null>;
  private readonly nowProvider: () => Date;

  constructor(options: InMemoryProsthesisRepositoryOptions = {}) {
    this.orders = (options.initialOrders ?? []).map(cloneOrder);
    this.injectedUsers = options.users
      ? options.users.map((user) => ({ ...user, roles: [...user.roles] }))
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
  }

  private assertAccess(actor: ProsthesisActor): void {
    if (!hasPermission(actor.user, "prosthesis:access")) {
      throw new ForbiddenError("Usuário sem permissão para acessar o controle de prótese.");
    }
  }

  private getDirectoryUsers(clinicId: ID): User[] {
    if (this.injectedUsers !== null) {
      return this.injectedUsers.filter((user) => user.clinic_id === clinicId);
    }
    return sharedDemoDirectoryStore.listUsers(clinicId);
  }

  private async assertValidPatient(actor: ProsthesisActor, patientId: ID): Promise<Patient> {
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }
    return patient;
  }

  private assertValidDentist(clinicId: ID, dentistId: ID): User {
    const dentist = this.getDirectoryUsers(clinicId).find(
      (user) =>
        user.id === dentistId &&
        user.clinic_id === clinicId &&
        user.active &&
        user.roles.includes("dentista") &&
        Boolean(user.cro?.trim()),
    );
    if (!dentist) {
      throw new ValidationError("Dentista responsável não encontrado ou inativo nesta clínica.");
    }
    return dentist;
  }

  async listOrders(
    actor: ProsthesisActor,
    params?: ProsthesisListParams,
  ): Promise<ProsthesisOrder[]> {
    this.assertAccess(actor);
    const includeInactive = params?.includeInactive ?? false;
    const labFilter = params?.laboratory?.trim().toLowerCase() ?? "";

    return this.orders
      .filter((order) => {
        if (order.clinic_id !== actor.user.clinic_id) {
          return false;
        }
        if (!includeInactive && !order.active) {
          return false;
        }
        if (params?.status && order.status !== params.status) {
          return false;
        }
        if (params?.patientId && order.patient_id !== params.patientId) {
          return false;
        }
        if (params?.dentistId && order.dentist_id !== params.dentistId) {
          return false;
        }
        if (labFilter && order.laboratory_name.toLowerCase() !== labFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(cloneOrder);
  }

  async getById(actor: ProsthesisActor, id: ID): Promise<ProsthesisOrder | null> {
    this.assertAccess(actor);
    const found = this.orders.find(
      (order) => order.id === id && order.clinic_id === actor.user.clinic_id,
    );
    return found ? cloneOrder(found) : null;
  }

  async createOrder(actor: ProsthesisActor, input: ProsthesisOrderInput): Promise<ProsthesisOrder> {
    this.assertAccess(actor);

    const parsed = prosthesisOrderInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do pedido de prótese inválidos.",
      );
    }

    const data = parsed.data;
    await this.assertValidPatient(actor, data.patient_id);
    this.assertValidDentist(actor.user.clinic_id, data.dentist_id);

    if (data.treatment_item_id) {
      const duplicate = this.orders.find(
        (order) =>
          order.clinic_id === actor.user.clinic_id &&
          order.active &&
          order.treatment_item_id === data.treatment_item_id,
      );
      if (duplicate) {
        throw new ConflictError(
          "Já existe um pedido protético ativo vinculado a este item do plano de tratamento.",
        );
      }
    }

    const nowIso = this.nowProvider().toISOString();
    const created: ProsthesisOrder = {
      id: generateUuid(),
      clinic_id: actor.user.clinic_id,
      created_by: actor.user.id,
      patient_id: data.patient_id,
      dentist_id: data.dentist_id,
      treatment_plan_id: data.treatment_plan_id,
      treatment_item_id: data.treatment_item_id,
      tooth_fdi: data.tooth_fdi,
      procedure_name: data.procedure_name,
      prosthesis_type: data.prosthesis_type,
      laboratory_name: data.laboratory_name,
      shade: data.shade,
      cost_cents: data.cost_cents,
      due_date: data.due_date,
      status: "solicitacao",
      notes: data.notes,
      active: true,
      created_at: nowIso,
      updated_at: nowIso,
    };

    this.orders.push(cloneOrder(created));
    return cloneOrder(created);
  }

  async updateOrder(
    actor: ProsthesisActor,
    id: ID,
    input: ProsthesisOrderInput,
  ): Promise<ProsthesisOrder> {
    this.assertAccess(actor);

    const index = this.orders.findIndex(
      (order) => order.id === id && order.clinic_id === actor.user.clinic_id,
    );
    if (index === -1) {
      throw new NotFoundError("Pedido de prótese não encontrado nesta clínica.");
    }

    const current = this.orders[index];
    if (!current.active) {
      throw new ConflictError("Não é possível editar um pedido de prótese arquivado.");
    }

    const parsed = prosthesisOrderInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do pedido de prótese inválidos.",
      );
    }

    const data = parsed.data;
    await this.assertValidPatient(actor, data.patient_id);
    this.assertValidDentist(actor.user.clinic_id, data.dentist_id);

    if (data.treatment_item_id) {
      const duplicate = this.orders.find(
        (order) =>
          order.clinic_id === actor.user.clinic_id &&
          order.id !== id &&
          order.active &&
          order.treatment_item_id === data.treatment_item_id,
      );
      if (duplicate) {
        throw new ConflictError(
          "Outro pedido protético ativo já está vinculado a este item do plano.",
        );
      }
    }

    const updated: ProsthesisOrder = {
      ...current,
      patient_id: data.patient_id,
      dentist_id: data.dentist_id,
      treatment_plan_id: data.treatment_plan_id,
      treatment_item_id: data.treatment_item_id,
      tooth_fdi: data.tooth_fdi,
      procedure_name: data.procedure_name,
      prosthesis_type: data.prosthesis_type,
      laboratory_name: data.laboratory_name,
      shade: data.shade,
      cost_cents: data.cost_cents,
      due_date: data.due_date,
      notes: data.notes,
      updated_at: this.nowProvider().toISOString(),
    };

    this.orders[index] = cloneOrder(updated);
    return cloneOrder(updated);
  }

  async transitionStatus(
    actor: ProsthesisActor,
    id: ID,
    nextStatus: ProsthesisOrderStatus,
  ): Promise<ProsthesisOrder> {
    this.assertAccess(actor);

    const parsedStatus = prosthesisOrderStatusSchema.safeParse(nextStatus);
    if (!parsedStatus.success) {
      throw new ValidationError("Etapa do Kanban de prótese inválida.");
    }

    const index = this.orders.findIndex(
      (order) => order.id === id && order.clinic_id === actor.user.clinic_id,
    );
    if (index === -1) {
      throw new NotFoundError("Pedido de prótese não encontrado nesta clínica.");
    }

    const current = this.orders[index];
    if (!current.active) {
      throw new ConflictError("Não é possível mover um pedido de prótese arquivado.");
    }
    if (current.status === nextStatus) {
      return cloneOrder(current);
    }

    const nowIso = this.nowProvider().toISOString();
    const updated: ProsthesisOrder = {
      ...current,
      status: nextStatus,
      sent_at: nextStatus === "enviado_laboratorio" ? (current.sent_at ?? nowIso) : current.sent_at,
      returned_at:
        nextStatus === "retornado_clinica" ? (current.returned_at ?? nowIso) : current.returned_at,
      installed_at:
        nextStatus === "instalado" ? (current.installed_at ?? nowIso) : current.installed_at,
      updated_at: nowIso,
    };

    this.orders[index] = cloneOrder(updated);
    return cloneOrder(updated);
  }

  async archiveOrder(actor: ProsthesisActor, id: ID): Promise<ProsthesisOrder> {
    this.assertAccess(actor);

    const index = this.orders.findIndex(
      (order) => order.id === id && order.clinic_id === actor.user.clinic_id,
    );
    if (index === -1) {
      throw new NotFoundError("Pedido de prótese não encontrado nesta clínica.");
    }

    const current = this.orders[index];
    if (!current.active) {
      return cloneOrder(current);
    }

    const archived: ProsthesisOrder = {
      ...current,
      active: false,
      updated_at: this.nowProvider().toISOString(),
    };

    this.orders[index] = cloneOrder(archived);
    return cloneOrder(archived);
  }
}

export function createInMemoryProsthesisRepository(
  options?: InMemoryProsthesisRepositoryOptions,
): ProsthesisRepository {
  return new InMemoryProsthesisRepository(options);
}

export const prosthesisRepository: ProsthesisRepository = new InMemoryProsthesisRepository();
