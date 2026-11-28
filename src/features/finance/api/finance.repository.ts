import type {
  CashClosing,
  Cents,
  ClinicFinancePolicy,
  ID,
  LocalDate,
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
  sharedDemoClinicConfigStore,
  type InMemoryDemoClinicConfigStore,
} from "@/shared/api/demo-clinic-config-store";
import {
  sharedDemoDirectoryStore,
  type InMemoryDemoDirectoryStore,
} from "@/shared/api/demo-directory-store";
import { sharedDemoPlansStore, type InMemoryDemoPlansStore } from "@/shared/api/demo-plans-store";
import {
  createDemoTransactionsStore,
  sharedDemoTransactionsStore,
  type InMemoryDemoTransactionsStore,
} from "@/shared/api/demo-transactions-store";
import { CLINIC_TIMEZONE, isoToLocalDate } from "@/shared/lib/date";
import { toCents } from "@/shared/lib/money";
import { hasAnyRole, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import { treatmentPlansRepository } from "@/features/treatment-plans";
import {
  canCancelTransaction,
  canSettleTransaction,
  computeDentistCommissions,
  computeExpectedCashClosingByMethod,
  type DentistCommissionRow,
} from "@/features/finance/lib/finance-rules";
import {
  cancelTransactionInputSchema,
  createCashClosingInputSchema,
  createManualTransactionInputSchema,
  payoutCommissionInputSchema,
  settleTransactionInputSchema,
  type CancelTransactionInput,
  type CreateCashClosingInput,
  type CreateManualTransactionInput,
  type PayoutCommissionInput,
  type SettleTransactionInput,
} from "@/features/finance/schemas/finance.schema";

/** Marked DEMO explicitly so go-live guardrails detect non-persistent adapter. */
export const FINANCE_REPOSITORY_MODE = REPOSITORY_MODE;

export interface FinanceActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface CommissionFilters {
  fromDate?: LocalDate;
  toDate?: LocalDate;
}

export interface CommissionSummaryResult {
  scope: "all" | "own";
  policy: ClinicFinancePolicy;
  rows: DentistCommissionRow[];
  totalGrossReceivedCents: Cents;
  totalMdrFeeCents: Cents;
  totalProcedureCostCents: Cents;
  totalNetBaseCents: Cents;
  totalCommissionCents: Cents;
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
  listCashClosings(actor: FinanceActor): Promise<CashClosing[]>;
  createCashClosing(actor: FinanceActor, input: CreateCashClosingInput): Promise<CashClosing>;
  getCommissionSummary(
    actor: FinanceActor,
    filters?: CommissionFilters,
  ): Promise<CommissionSummaryResult>;
  payoutCommission(actor: FinanceActor, input: PayoutCommissionInput): Promise<Transaction>;
  listClinicPlans(actor: FinanceActor): Promise<TreatmentPlan[]>;
  listDiscountAuditPlans(actor: FinanceActor): Promise<TreatmentPlan[]>;
  getFinancePolicy(actor: FinanceActor): Promise<ClinicFinancePolicy>;
}

function generateUuid(prefix: string): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function cloneCashClosing(closing: CashClosing): CashClosing {
  return {
    ...closing,
    expected_by_method_cents: { ...closing.expected_by_method_cents },
    counted_by_method_cents: { ...closing.counted_by_method_cents },
  };
}

export interface FinanceTreatmentPlanLookup {
  plan: Pick<TreatmentPlan, "id" | "clinic_id" | "patient_id">;
  items: ReadonlyArray<Pick<TreatmentItem, "id" | "clinic_id">>;
}

export interface InMemoryFinanceRepositoryOptions {
  transactionsStore?: InMemoryDemoTransactionsStore;
  plansStore?: InMemoryDemoPlansStore;
  directoryStore?: InMemoryDemoDirectoryStore;
  clinicConfigStore?: InMemoryDemoClinicConfigStore;
  initialTransactions?: Transaction[];
  initialCashClosings?: CashClosing[];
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
  private readonly plansStore: InMemoryDemoPlansStore;
  private readonly directoryStore: InMemoryDemoDirectoryStore;
  private readonly clinicConfigStore: InMemoryDemoClinicConfigStore;
  private readonly cashClosings: CashClosing[];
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
    this.plansStore = options.plansStore ?? sharedDemoPlansStore;
    this.directoryStore = options.directoryStore ?? sharedDemoDirectoryStore;
    this.clinicConfigStore = options.clinicConfigStore ?? sharedDemoClinicConfigStore;
    this.cashClosings = (options.initialCashClosings ?? []).map(cloneCashClosing);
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

  private assertCommissionRead(actor: FinanceActor): void {
    if (!hasPermission(actor.user, "finance:commissions_own")) {
      throw new ForbiddenError(
        "Apenas Gestor ou Dentista ativo (com CRO) pode consultar comissões.",
      );
    }
  }

  private assertGestorPayout(actor: FinanceActor): void {
    if (!hasAnyRole(actor.user, ["gestor"])) {
      throw new ForbiddenError(
        "Somente o papel Gestor ativo pode registrar pagamento de repasse/comissão.",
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

  async listCashClosings(actor: FinanceActor): Promise<CashClosing[]> {
    this.assertRead(actor);
    const clinicId = actor.user.clinic_id;
    return this.cashClosings
      .filter((closing) => closing.clinic_id === clinicId)
      .sort((a, b) => {
        const dateCmp = b.closing_date.localeCompare(a.closing_date);
        if (dateCmp !== 0) {
          return dateCmp;
        }
        return b.created_at.localeCompare(a.created_at);
      })
      .map(cloneCashClosing);
  }

  async createCashClosing(
    actor: FinanceActor,
    input: CreateCashClosingInput,
  ): Promise<CashClosing> {
    this.assertWrite(actor);

    const parsed = createCashClosingInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do fechamento de caixa inválidos.",
      );
    }

    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const clinicTxs = this.transactionsStore.listByClinic(clinicId);
      const expected = computeExpectedCashClosingByMethod(
        clinicTxs,
        data.closing_date,
        CLINIC_TIMEZONE,
      );

      const countedTotalCents = toCents(
        data.counted_by_method_cents.pix +
          data.counted_by_method_cents.cartao +
          data.counted_by_method_cents.dinheiro,
      );
      const discrepancyCents = countedTotalCents - expected.expectedTotalCents;

      if (discrepancyCents !== 0) {
        if (!data.justification || data.justification.trim().length < 5) {
          throw new ValidationError(
            "Justificativa obrigatória (mínimo 5 caracteres) quando houver diferença entre esperado e conferido.",
          );
        }
      }

      const nowIso = this.nowProvider().toISOString();
      const created: CashClosing = {
        id: generateUuid("close"),
        clinic_id: clinicId,
        closed_by: actor.user.id,
        closing_date: data.closing_date,
        shift: data.shift,
        expected_by_method_cents: expected.expectedByMethodCents,
        counted_by_method_cents: {
          pix: data.counted_by_method_cents.pix,
          cartao: data.counted_by_method_cents.cartao,
          dinheiro: data.counted_by_method_cents.dinheiro,
        },
        expected_total_cents: expected.expectedTotalCents,
        counted_total_cents: countedTotalCents,
        discrepancy_cents: discrepancyCents,
        justification: data.justification,
        created_at: nowIso,
      };

      this.cashClosings.push(cloneCashClosing(created));
      return cloneCashClosing(created);
    });
  }

  async getCommissionSummary(
    actor: FinanceActor,
    filters: CommissionFilters = {},
  ): Promise<CommissionSummaryResult> {
    this.assertCommissionRead(actor);

    const clinicId = actor.user.clinic_id;
    const isGestor = hasAnyRole(actor.user, ["gestor"]);
    const policy = this.clinicConfigStore.getFinancePolicy(clinicId);

    const allDentists = this.directoryStore
      .listUsers(clinicId)
      .filter((u) => u.roles.includes("dentista"));
    const scopedDentists = isGestor
      ? allDentists
      : allDentists.filter((u) => u.id === actor.user.id);

    const clinicPlans = this.plansStore.listPlans(clinicId);
    const planItemsByPlanId = new Map<ID, TreatmentItem[]>();
    for (const plan of clinicPlans) {
      planItemsByPlanId.set(plan.id, this.plansStore.listItemsByPlan(clinicId, plan.id));
    }

    const clinicTxs = this.transactionsStore.listByClinic(clinicId).filter((tx) => {
      if (tx.kind !== "receita" || tx.status !== "pago" || !tx.paid_at) {
        return false;
      }
      const paidDate = isoToLocalDate(tx.paid_at, CLINIC_TIMEZONE);
      if (filters.fromDate && paidDate < filters.fromDate) {
        return false;
      }
      if (filters.toDate && paidDate > filters.toDate) {
        return false;
      }
      return true;
    });

    const rows = computeDentistCommissions({
      transactions: clinicTxs,
      plans: clinicPlans,
      planItemsByPlanId,
      dentists: scopedDentists,
      policy,
    });

    let grossSum = 0;
    let mdrSum = 0;
    let costSum = 0;
    let netBaseSum = 0;
    let commissionSum = 0;
    for (const row of rows) {
      grossSum += row.grossReceivedCents;
      mdrSum += row.mdrFeeCents;
      costSum += row.procedureCostCents;
      netBaseSum += row.netBaseCents;
      commissionSum += row.commissionCents;
    }

    return {
      scope: isGestor ? "all" : "own",
      policy,
      rows,
      totalGrossReceivedCents: toCents(grossSum),
      totalMdrFeeCents: toCents(mdrSum),
      totalProcedureCostCents: toCents(costSum),
      totalNetBaseCents: toCents(netBaseSum),
      totalCommissionCents: toCents(commissionSum),
    };
  }

  async payoutCommission(actor: FinanceActor, input: PayoutCommissionInput): Promise<Transaction> {
    this.assertGestorPayout(actor);

    const parsed = payoutCommissionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do repasse de comissão inválidos.",
      );
    }

    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const dentist = this.directoryStore.findUserById(clinicId, data.dentist_id);
      if (!dentist || !dentist.roles.includes("dentista")) {
        throw new NotFoundError("Dentista informado não encontrado nesta clínica.");
      }

      const nowIso = this.nowProvider().toISOString();
      const description = data.notes
        ? `Repasse de comissão — ${dentist.full_name} (${data.notes})`
        : `Repasse de comissão — ${dentist.full_name}`;

      const payoutTx: Transaction = {
        id: generateUuid("tx"),
        clinic_id: clinicId,
        created_by: actor.user.id,
        kind: "despesa",
        status: "pago",
        description,
        category: "Folha / Repasse",
        amount_cents: data.amount_cents,
        due_date: data.reference_date,
        paid_at: nowIso,
        payment_method: data.payment_method,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const [saved] = this.transactionsStore.appendAtomic(clinicId, [payoutTx]);
      return saved;
    });
  }

  async listClinicPlans(actor: FinanceActor): Promise<TreatmentPlan[]> {
    this.assertRead(actor);
    return this.plansStore.listPlans(actor.user.clinic_id);
  }

  async listDiscountAuditPlans(actor: FinanceActor): Promise<TreatmentPlan[]> {
    this.assertRead(actor);
    return this.plansStore
      .listPlans(actor.user.clinic_id)
      .filter((plan) => plan.discount_cents > 0);
  }

  async getFinancePolicy(actor: FinanceActor): Promise<ClinicFinancePolicy> {
    if (
      !hasPermission(actor.user, "finance:access") &&
      !hasPermission(actor.user, "finance:commissions_own")
    ) {
      throw new ForbiddenError("Sem permissão para consultar a política financeira da clínica.");
    }
    return this.clinicConfigStore.getFinancePolicy(actor.user.clinic_id);
  }
}

export function createInMemoryFinanceRepository(
  options?: InMemoryFinanceRepositoryOptions,
): FinanceRepository {
  return new InMemoryFinanceRepository(options);
}

export const financeRepository: FinanceRepository = new InMemoryFinanceRepository();
