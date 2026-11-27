import type {
  ID,
  Patient,
  Transaction,
  TreatmentItem,
  TreatmentPlan,
  User,
} from "@/shared/types/domain";
import {
  ForbiddenError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";
import {
  createDemoTransactionsStore,
  sharedDemoTransactionsStore,
  type InMemoryDemoTransactionsStore,
} from "@/shared/api/demo-transactions-store";
import { hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import { treatmentPlansRepository } from "@/features/treatment-plans";
import { canCancelTransaction, canSettleTransaction } from "@/features/finance/lib/finance-rules";
import {
  cancelTransactionInputSchema,
  createManualTransactionInputSchema,
  settleTransactionInputSchema,
  type CancelTransactionInput,
  type CreateManualTransactionInput,
  type SettleTransactionInput,
} from "@/features/finance/schemas/finance.schema";

/** Marked DEMO explicitly so go-live guardrails detect non-persistent adapter. */
export const FINANCE_REPOSITORY_MODE = REPOSITORY_MODE;

export interface FinanceActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface FinanceRepository {
  listTransactions(actor: FinanceActor): Promise<Transaction[]>;
  createManualTransaction(
    actor: FinanceActor,
    input: CreateManualTransactionInput,
  ): Promise<Transaction>;
  settleTransaction(
    actor: FinanceActor,
    transactionId: ID,
    input: SettleTransactionInput,
  ): Promise<Transaction>;
  cancelTransaction(
    actor: FinanceActor,
    transactionId: ID,
    input: CancelTransactionInput,
  ): Promise<Transaction>;
}

function generateUuid(prefix: string): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface FinanceTreatmentPlanLookup {
  plan: Pick<TreatmentPlan, "id" | "clinic_id" | "patient_id">;
  items: ReadonlyArray<Pick<TreatmentItem, "id" | "clinic_id">>;
}

export interface InMemoryFinanceRepositoryOptions {
  transactionsStore?: InMemoryDemoTransactionsStore;
  initialTransactions?: Transaction[];
  getPatientById?: (actor: FinanceActor, patientId: ID) => Promise<Patient | null>;
  getTreatmentPlanById?: (
    actor: FinanceActor,
    planId: ID,
  ) => Promise<FinanceTreatmentPlanLookup | null>;
  nowProvider?: () => Date;
  simulatedAsyncDelayMs?: number;
}

export class InMemoryFinanceRepository implements FinanceRepository {
  private readonly transactionsStore: InMemoryDemoTransactionsStore;
  private readonly getPatientById: (actor: FinanceActor, patientId: ID) => Promise<Patient | null>;
  private readonly getTreatmentPlanById: (
    actor: FinanceActor,
    planId: ID,
  ) => Promise<FinanceTreatmentPlanLookup | null>;
  private readonly nowProvider: () => Date;
  private readonly simulatedAsyncDelayMs: number;
  private readonly clinicLocks = new Map<ID, Promise<void>>();

  constructor(options: InMemoryFinanceRepositoryOptions = {}) {
    this.transactionsStore =
      options.transactionsStore ??
      (options.initialTransactions !== undefined
        ? createDemoTransactionsStore(options.initialTransactions)
        : sharedDemoTransactionsStore);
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
    this.getTreatmentPlanById =
      options.getTreatmentPlanById ??
      ((actor, planId) => treatmentPlansRepository.getPlanById({ user: actor.user }, planId));
    this.nowProvider = options.nowProvider ?? (() => new Date());
    this.simulatedAsyncDelayMs = options.simulatedAsyncDelayMs ?? 0;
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

  private assertRead(actor: FinanceActor): void {
    if (!hasPermission(actor.user, "finance:access")) {
      throw new ForbiddenError("Usuário sem permissão para acessar o módulo financeiro.");
    }
  }

  private assertWrite(actor: FinanceActor): void {
    if (!hasPermission(actor.user, "finance:write")) {
      throw new ForbiddenError(
        "Apenas recepção ou gestor ativo podem registrar lançamentos e baixas financeiras.",
      );
    }
  }

  private assertCancel(actor: FinanceActor): void {
    if (!hasPermission(actor.user, "finance:cancel")) {
      throw new ForbiddenError(
        "Somente o papel Gestor pode cancelar registros financeiros auditáveis.",
      );
    }
  }

  async listTransactions(actor: FinanceActor): Promise<Transaction[]> {
    this.assertRead(actor);
    return this.transactionsStore.listByClinic(actor.user.clinic_id);
  }

  async createManualTransaction(
    actor: FinanceActor,
    input: CreateManualTransactionInput,
  ): Promise<Transaction> {
    this.assertWrite(actor);

    const parsed = createManualTransactionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do lançamento financeiro inválidos.",
      );
    }

    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      if (data.treatment_item_id && !data.treatment_plan_id) {
        throw new ValidationError(
          "Informe o plano de tratamento correspondente ao vincular um item do orçamento.",
        );
      }

      let resolvedPatientId = data.patient_id;
      if (data.treatment_plan_id) {
        const planDetails = await this.getTreatmentPlanById(actor, data.treatment_plan_id);
        if (!planDetails || planDetails.plan.clinic_id !== clinicId) {
          throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
        }
        if (resolvedPatientId && resolvedPatientId !== planDetails.plan.patient_id) {
          throw new ValidationError(
            "O paciente informado não corresponde ao titular do plano de tratamento.",
          );
        }
        resolvedPatientId = resolvedPatientId ?? planDetails.plan.patient_id;

        if (data.treatment_item_id) {
          const itemMatches = planDetails.items.some(
            (item) => item.id === data.treatment_item_id && item.clinic_id === clinicId,
          );
          if (!itemMatches) {
            throw new NotFoundError("Item do plano de tratamento não encontrado neste orçamento.");
          }
        }
      }

      if (resolvedPatientId) {
        const patient = await this.getPatientById(actor, resolvedPatientId);
        if (!patient || patient.clinic_id !== clinicId) {
          throw new NotFoundError("Paciente informado não pertence à clínica atual.");
        }
      }

      const nowIso = this.nowProvider().toISOString();
      const created: Transaction = {
        id: generateUuid("tx"),
        clinic_id: clinicId,
        patient_id: resolvedPatientId,
        treatment_plan_id: data.treatment_plan_id,
        treatment_item_id: data.treatment_item_id,
        created_by: actor.user.id,
        kind: data.kind,
        status: data.mark_as_paid ? "pago" : "pendente",
        description: data.description,
        category: data.category,
        amount_cents: data.amount_cents,
        due_date: data.due_date,
        paid_at: data.mark_as_paid ? (data.paid_at ?? nowIso) : undefined,
        payment_method: data.mark_as_paid ? data.payment_method : undefined,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const [saved] = this.transactionsStore.appendAtomic(clinicId, [created]);
      return saved;
    });
  }

  async settleTransaction(
    actor: FinanceActor,
    transactionId: ID,
    input: SettleTransactionInput,
  ): Promise<Transaction> {
    this.assertWrite(actor);

    const parsed = settleTransactionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados da baixa financeira inválidos.",
      );
    }

    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const existing = this.transactionsStore.findById(clinicId, transactionId);
      if (!existing) {
        throw new NotFoundError("Lançamento financeiro não encontrado nesta clínica.");
      }

      if (!canSettleTransaction(existing)) {
        throw new ValidationError(
          `Apenas lançamentos pendentes podem receber baixa integral (status atual: "${existing.status}").`,
        );
      }

      const nowIso = this.nowProvider().toISOString();
      const paidAt = data.paid_at ?? nowIso;

      // Full settlement only: `amount_cents` stays intact and clinical plan statuses are untouched (FI-03 / FI-06).
      return this.transactionsStore.updateById(clinicId, transactionId, (current) => ({
        ...current,
        status: "pago",
        payment_method: data.payment_method,
        paid_at: paidAt,
        updated_at: nowIso,
      }));
    });
  }

  async cancelTransaction(
    actor: FinanceActor,
    transactionId: ID,
    input: CancelTransactionInput,
  ): Promise<Transaction> {
    this.assertCancel(actor);

    const parsed = cancelTransactionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Motivo de cancelamento inválido.",
      );
    }

    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const existing = this.transactionsStore.findById(clinicId, transactionId);
      if (!existing) {
        throw new NotFoundError("Lançamento financeiro não encontrado nesta clínica.");
      }

      if (!canCancelTransaction(existing)) {
        throw new ValidationError("Este lançamento financeiro já foi cancelado anteriormente.");
      }

      const nowIso = this.nowProvider().toISOString();

      // Auditable soft cancellation preserving full record + reason; no hard delete (FI-06).
      return this.transactionsStore.updateById(clinicId, transactionId, (current) => ({
        ...current,
        status: "cancelado",
        cancelled_at: nowIso,
        cancel_reason: data.cancel_reason,
        updated_at: nowIso,
      }));
    });
  }
}

export function createInMemoryFinanceRepository(
  options?: InMemoryFinanceRepositoryOptions,
): FinanceRepository {
  return new InMemoryFinanceRepository(options);
}

export const financeRepository: FinanceRepository = new InMemoryFinanceRepository();
