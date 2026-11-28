import type {
  BasisPoints,
  CashShift,
  Cents,
  ClinicFinancePolicy,
  ID,
  ISODateTime,
  LocalDate,
  PaymentMethod,
  Transaction,
  TransactionKind,
  TreatmentItem,
  TreatmentPlan,
  User,
} from "@/shared/types/domain";
import { DEFAULT_DISCOUNT_AUDIT_THRESHOLD_BPS } from "@/shared/api/demo-clinic-config-store";
import {
  CLINIC_TIMEZONE,
  formatISODateTimeBR,
  formatLocalDateBR,
  isoToLocalDate,
} from "@/shared/lib/date";
import { formatCentsToBRL, isValidCents, toCents } from "@/shared/lib/money";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "PIX",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
};

export const PAYMENT_METHODS_ORDER: readonly PaymentMethod[] = ["pix", "cartao", "dinheiro"];

export const CASH_SHIFT_LABELS: Record<CashShift, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  integral: "Integral",
};

export const TRANSACTION_KIND_LABELS: Record<TransactionKind, string> = {
  receita: "Entrada (Receita)",
  despesa: "Saída (Despesa)",
};

export const MANUAL_INCOME_CATEGORIES = [
  "Consulta avulsa",
  "Procedimento avulso",
  "Ajuste de receita",
  "Outros",
] as const;

export const MANUAL_EXPENSE_CATEGORIES = [
  "Materiais e insumos",
  "Laboratório de prótese",
  "Aluguel / Infraestrutura",
  "Energia / Água / Internet",
  "Folha / Repasse",
  "Outros",
] as const;

export type ReceivableDueState = "atrasado" | "vence_hoje" | "a_vencer";

export interface ReceivablesFilterOptions {
  dueState?: ReceivableDueState | "all";
  fromDate?: LocalDate;
  toDate?: LocalDate;
  patientId?: ID;
  search?: string;
  patientNamesById?: ReadonlyMap<ID, string>;
  today: LocalDate;
}

export interface ReceivablesSummary {
  totalPendingCents: Cents;
  overdueCents: Cents;
  dueTodayCents: Cents;
  upcomingCents: Cents;
  count: number;
  overdueCount: number;
}

export interface CashflowFilterOptions {
  fromDate?: LocalDate;
  toDate?: LocalDate;
  kind?: TransactionKind | "all";
  paymentMethod?: PaymentMethod | "all";
  search?: string;
  patientNamesById?: ReadonlyMap<ID, string>;
  timeZone?: string;
}

export interface DailyCashflowRow {
  date: LocalDate;
  incomeCents: Cents;
  expenseCents: Cents;
  netBalanceCents: number;
  count: number;
}

export interface CashflowSummary {
  totalIncomeCents: Cents;
  totalExpenseCents: Cents;
  netBalanceCents: number;
  paidCount: number;
  daily: DailyCashflowRow[];
}

export interface PlanFinancialReconciliation {
  planTotalCents: Cents;
  billedCents: Cents;
  paidCents: Cents;
  pendingCents: Cents;
  cancelledCents: Cents;
  isReconciled: boolean;
}

export interface PaymentMethodDistributionRow {
  method: PaymentMethod;
  label: string;
  incomeCents: Cents;
  expenseCents: Cents;
  netCents: number;
  count: number;
  sharePercent: number;
}

export interface BudgetConversionMetrics {
  totalPlans: number;
  draftCount: number;
  approvedCount: number;
  conversionRatePercent: number;
  draftTotalCents: Cents;
  approvedTotalCents: Cents;
}

export interface DelinquencyMetrics {
  overdueCents: Cents;
  overdueCount: number;
  overduePatientCount: number;
}

export interface DiscountAuditEntry {
  planId: ID;
  patientId: ID;
  dentistId: ID;
  title?: string;
  status: TreatmentPlan["status"];
  subtotalCents: Cents;
  discountCents: Cents;
  totalCents: Cents;
  discountBps: BasisPoints;
  exceedsThreshold: boolean;
  discountReason?: string;
  createdAt: ISODateTime;
}

export interface FinanceBiMetrics {
  paymentMethodDistribution: PaymentMethodDistributionRow[];
  budgetConversion: BudgetConversionMetrics;
  delinquency: DelinquencyMetrics;
  discountAudit: DiscountAuditEntry[];
  exceededDiscountCount: number;
  thresholdBps: BasisPoints;
}

export interface FinanceBiOptions {
  discountAuditThresholdBps?: BasisPoints;
}

export interface ComputeDentistCommissionsInput {
  transactions: readonly Transaction[];
  plans: readonly TreatmentPlan[];
  planItemsByPlanId:
    ReadonlyMap<ID, readonly TreatmentItem[]> | Record<ID, readonly TreatmentItem[]>;
  dentists: readonly Pick<
    User,
    "id" | "full_name" | "cro" | "roles" | "commission_rate_bps" | "active"
  >[];
  policy: Pick<ClinicFinancePolicy, "mdr_bps_by_method">;
}

export interface DentistCommissionRow {
  dentistId: ID;
  dentistName: string;
  cro?: string;
  commissionRateBps: BasisPoints;
  paidTransactionCount: number;
  grossReceivedCents: Cents;
  mdrFeeCents: Cents;
  procedureCostCents: Cents;
  netBaseCents: Cents;
  commissionCents: Cents;
}

export interface ExpectedCashClosingSummary {
  expectedByMethodCents: Record<PaymentMethod, Cents>;
  expectedTotalCents: Cents;
  paidExpenseTotalCents: Cents;
  paidIncomeCount: number;
}

/** Validate safe integer BasisPoints (0..10000). */
export function isValidBasisPoints(bps: unknown): bps is BasisPoints {
  return typeof bps === "number" && Number.isSafeInteger(bps) && bps >= 0 && bps <= 10000;
}

/**
 * Pure integer basis points calculation: `Math.round((amountCents * bps) / 10000)`.
 * Rejects floats, negatives, bps > 10000, and unsafe integer overflow.
 */
export function calculateBpsAmountCents(amountCents: Cents, bps: BasisPoints): Cents {
  if (!isValidCents(amountCents)) {
    throw new RangeError(`Valor em centavos inválido para cálculo de taxa: ${String(amountCents)}`);
  }
  if (!isValidBasisPoints(bps)) {
    throw new RangeError(`Basis points inválido (esperado inteiro 0..10000): ${String(bps)}`);
  }
  const product = amountCents * bps;
  if (!Number.isSafeInteger(product)) {
    throw new RangeError("Estouro numérico ao calcular percentual em basis points.");
  }
  return toCents(Math.round(product / 10000));
}

/** Format `BasisPoints` as pt-BR percentage string (e.g. 350 -> "3,5%", 4000 -> "40%"). */
export function formatBasisPointsPercent(bps: BasisPoints): string {
  if (!isValidBasisPoints(bps)) {
    return "0%";
  }
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  if (frac === 0) {
    return `${whole}%`;
  }
  const fracStr = String(frac).padStart(2, "0").replace(/0+$/, "");
  return `${whole},${fracStr}%`;
}

/** Classify due state of a pending receivable using pure `LocalDate` string comparison. */
export function classifyReceivableDueState(
  dueDate: LocalDate,
  today: LocalDate,
): ReceivableDueState {
  if (dueDate < today) {
    return "atrasado";
  }
  if (dueDate === today) {
    return "vence_hoje";
  }
  return "a_vencer";
}

export function canSettleTransaction(tx: Pick<Transaction, "status">): boolean {
  return tx.status === "pendente";
}

export function canCancelTransaction(tx: Pick<Transaction, "status">): boolean {
  return tx.status !== "cancelado";
}

function matchesSearch(
  tx: Transaction,
  searchTerm: string,
  patientNamesById?: ReadonlyMap<ID, string>,
): boolean {
  if (!searchTerm) {
    return true;
  }
  const needle = searchTerm.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  const patientName = tx.patient_id ? (patientNamesById?.get(tx.patient_id) ?? "") : "";
  return (
    tx.description.toLowerCase().includes(needle) ||
    tx.category.toLowerCase().includes(needle) ||
    patientName.toLowerCase().includes(needle)
  );
}

/**
 * Filter pending income transactions (`status === "pendente" && kind === "receita"`) for
 * Accounts Receivable (`FI-05`), ordered ascending by `due_date` then `installment_no`.
 */
export function selectReceivables(
  transactions: readonly Transaction[],
  options: ReceivablesFilterOptions,
): Transaction[] {
  const dueStateFilter = options.dueState ?? "all";

  return transactions
    .filter((tx) => {
      if (tx.kind !== "receita" || tx.status !== "pendente") {
        return false;
      }
      if (options.patientId && tx.patient_id !== options.patientId) {
        return false;
      }
      if (options.fromDate && tx.due_date < options.fromDate) {
        return false;
      }
      if (options.toDate && tx.due_date > options.toDate) {
        return false;
      }
      if (dueStateFilter !== "all") {
        const dueState = classifyReceivableDueState(tx.due_date, options.today);
        if (dueState !== dueStateFilter) {
          return false;
        }
      }
      return matchesSearch(tx, options.search ?? "", options.patientNamesById);
    })
    .sort((a, b) => {
      const dateCmp = a.due_date.localeCompare(b.due_date);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      const instCmp = (a.installment_no ?? 0) - (b.installment_no ?? 0);
      if (instCmp !== 0) {
        return instCmp;
      }
      return a.created_at.localeCompare(b.created_at);
    });
}

/** Summarize pending receivables strictly in safe integer `Cents`. */
export function summarizeReceivables(
  receivables: readonly Transaction[],
  today: LocalDate,
): ReceivablesSummary {
  let totalSum = 0;
  let overdueSum = 0;
  let dueTodaySum = 0;
  let upcomingSum = 0;
  let count = 0;
  let overdueCount = 0;

  for (const tx of receivables) {
    if (tx.kind !== "receita" || tx.status !== "pendente") {
      continue;
    }
    if (!isValidCents(tx.amount_cents)) {
      throw new RangeError("Valor financeiro inválido em centavos.");
    }
    count += 1;
    totalSum += tx.amount_cents;

    const state = classifyReceivableDueState(tx.due_date, today);
    if (state === "atrasado") {
      overdueSum += tx.amount_cents;
      overdueCount += 1;
    } else if (state === "vence_hoje") {
      dueTodaySum += tx.amount_cents;
    } else {
      upcomingSum += tx.amount_cents;
    }
  }

  return {
    totalPendingCents: toCents(totalSum),
    overdueCents: toCents(overdueSum),
    dueTodayCents: toCents(dueTodaySum),
    upcomingCents: toCents(upcomingSum),
    count,
    overdueCount,
  };
}

/**
 * Return realized transactions (`status === "pago"` only, never `pendente` or `cancelado`)
 * filtered by local date of `paid_at` (`FI-05`). Ordered descending by `paid_at`.
 */
export function selectRealizedCashflow(
  transactions: readonly Transaction[],
  options: CashflowFilterOptions = {},
): Transaction[] {
  const timeZone = options.timeZone ?? CLINIC_TIMEZONE;
  const kindFilter = options.kind ?? "all";
  const methodFilter = options.paymentMethod ?? "all";

  return transactions
    .filter((tx) => {
      if (tx.status !== "pago" || !tx.paid_at) {
        return false;
      }
      if (kindFilter !== "all" && tx.kind !== kindFilter) {
        return false;
      }
      if (methodFilter !== "all" && tx.payment_method !== methodFilter) {
        return false;
      }
      const paidLocalDate = isoToLocalDate(tx.paid_at, timeZone);
      if (options.fromDate && paidLocalDate < options.fromDate) {
        return false;
      }
      if (options.toDate && paidLocalDate > options.toDate) {
        return false;
      }
      return matchesSearch(tx, options.search ?? "", options.patientNamesById);
    })
    .sort((a, b) => (b.paid_at ?? "").localeCompare(a.paid_at ?? ""));
}

/**
 * Aggregate realized transactions (`status === "pago"` only) by clinic local date of `paid_at`
 * in exact safe integer centavos (`FI-05`). Pending and cancelled transactions are excluded.
 */
export function computeCashflowSummary(
  transactions: readonly Transaction[],
  timeZone: string = CLINIC_TIMEZONE,
): CashflowSummary {
  const dailyMap = new Map<LocalDate, { incomeSum: number; expenseSum: number; count: number }>();
  let totalIncomeSum = 0;
  let totalExpenseSum = 0;
  let paidCount = 0;

  for (const tx of transactions) {
    if (tx.status !== "pago" || !tx.paid_at) {
      continue;
    }
    if (!isValidCents(tx.amount_cents)) {
      throw new RangeError("Valor financeiro inválido em centavos.");
    }

    const paidDate = isoToLocalDate(tx.paid_at, timeZone);
    const bucket = dailyMap.get(paidDate) ?? { incomeSum: 0, expenseSum: 0, count: 0 };

    if (tx.kind === "receita") {
      bucket.incomeSum += tx.amount_cents;
      totalIncomeSum += tx.amount_cents;
    } else {
      bucket.expenseSum += tx.amount_cents;
      totalExpenseSum += tx.amount_cents;
    }
    bucket.count += 1;
    paidCount += 1;
    dailyMap.set(paidDate, bucket);
  }

  const daily: DailyCashflowRow[] = Array.from(dailyMap.entries())
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([date, bucket]) => {
      const incomeCents = toCents(bucket.incomeSum);
      const expenseCents = toCents(bucket.expenseSum);
      const netBalanceCents = incomeCents - expenseCents;
      if (!Number.isSafeInteger(netBalanceCents)) {
        throw new RangeError("Estouro numérico no saldo diário.");
      }
      return {
        date,
        incomeCents,
        expenseCents,
        netBalanceCents,
        count: bucket.count,
      };
    });

  const totalIncomeCents = toCents(totalIncomeSum);
  const totalExpenseCents = toCents(totalExpenseSum);
  const netBalanceCents = totalIncomeCents - totalExpenseCents;
  if (!Number.isSafeInteger(netBalanceCents)) {
    throw new RangeError("Estouro numérico no saldo líquido do caixa.");
  }

  return {
    totalIncomeCents,
    totalExpenseCents,
    netBalanceCents,
    paidCount,
    daily,
  };
}

/**
 * Verify exact cent-level reconciliation between a `TreatmentPlan.total_cents` and its
 * active receivable installments (`pago + pendente`).
 */
export function reconcilePlanFinancials(
  planTotalCents: Cents,
  planTransactions: readonly Transaction[],
): PlanFinancialReconciliation {
  if (!isValidCents(planTotalCents)) {
    throw new RangeError("Total do plano inválido em centavos.");
  }

  let paidSum = 0;
  let pendingSum = 0;
  let cancelledSum = 0;

  for (const tx of planTransactions) {
    if (tx.kind !== "receita") {
      continue;
    }
    if (!isValidCents(tx.amount_cents)) {
      throw new RangeError("Valor de parcela inválido em centavos.");
    }
    if (tx.status === "pago") {
      paidSum += tx.amount_cents;
    } else if (tx.status === "pendente") {
      pendingSum += tx.amount_cents;
    } else {
      cancelledSum += tx.amount_cents;
    }
  }

  const paidCents = toCents(paidSum);
  const pendingCents = toCents(pendingSum);
  const cancelledCents = toCents(cancelledSum);
  const billedCents = toCents(paidCents + pendingCents);

  return {
    planTotalCents,
    billedCents,
    paidCents,
    pendingCents,
    cancelledCents,
    isReconciled: billedCents === planTotalCents,
  };
}

/**
 * Deterministic expected cash closing by payment method for `closingDate` in `timeZone`:
 * sums all realized income (`status === "pago" && kind === "receita"`) whose local `paid_at`
 * matches `closingDate`. Guarantees strictly non-negative `Cents` and exact sum reconciliation.
 */
export function computeExpectedCashClosingByMethod(
  transactions: readonly Transaction[],
  closingDate: LocalDate,
  timeZone: string = CLINIC_TIMEZONE,
): ExpectedCashClosingSummary {
  const sums: Record<PaymentMethod, number> = { pix: 0, cartao: 0, dinheiro: 0 };
  let paidExpenseSum = 0;
  let paidIncomeCount = 0;

  for (const tx of transactions) {
    if (tx.status !== "pago" || !tx.paid_at) {
      continue;
    }
    if (!isValidCents(tx.amount_cents)) {
      throw new RangeError("Valor financeiro inválido em centavos.");
    }
    const paidLocalDate = isoToLocalDate(tx.paid_at, timeZone);
    if (paidLocalDate !== closingDate) {
      continue;
    }

    if (tx.kind === "receita") {
      if (tx.payment_method) {
        sums[tx.payment_method] += tx.amount_cents;
      }
      paidIncomeCount += 1;
    } else {
      paidExpenseSum += tx.amount_cents;
    }
  }

  const expectedByMethodCents: Record<PaymentMethod, Cents> = {
    pix: toCents(sums.pix),
    cartao: toCents(sums.cartao),
    dinheiro: toCents(sums.dinheiro),
  };

  return {
    expectedByMethodCents,
    expectedTotalCents: toCents(sums.pix + sums.cartao + sums.dinheiro),
    paidExpenseTotalCents: toCents(paidExpenseSum),
    paidIncomeCount,
  };
}

/**
 * Compute managerial BI metrics strictly in safe integer `Cents` and `BasisPoints`:
 * - Realized payment method distribution (`pix`, `cartao`, `dinheiro`);
 * - Budget conversion rate (draft vs approved/in-progress/completed);
 * - Delinquency (`overdueCents`, `overdueCount`, `overduePatientCount`);
 * - Discount audit entries highlighting plans exceeding `discountAuditThresholdBps`.
 */
export function computeFinanceBiMetrics(
  transactions: readonly Transaction[],
  plans: readonly TreatmentPlan[],
  today: LocalDate,
  options: FinanceBiOptions = {},
): FinanceBiMetrics {
  const thresholdBps = options.discountAuditThresholdBps ?? DEFAULT_DISCOUNT_AUDIT_THRESHOLD_BPS;
  if (!isValidBasisPoints(thresholdBps)) {
    throw new RangeError("Teto de auditoria de desconto inválido em basis points.");
  }

  const methodBuckets: Record<
    PaymentMethod,
    { incomeSum: number; expenseSum: number; count: number }
  > = {
    pix: { incomeSum: 0, expenseSum: 0, count: 0 },
    cartao: { incomeSum: 0, expenseSum: 0, count: 0 },
    dinheiro: { incomeSum: 0, expenseSum: 0, count: 0 },
  };

  let totalRealizedIncome = 0;
  let overdueSum = 0;
  let overdueCount = 0;
  const overduePatientIds = new Set<ID>();

  for (const tx of transactions) {
    if (!isValidCents(tx.amount_cents)) {
      throw new RangeError("Valor financeiro inválido em centavos.");
    }

    if (tx.status === "pago" && tx.payment_method) {
      const bucket = methodBuckets[tx.payment_method];
      if (tx.kind === "receita") {
        bucket.incomeSum += tx.amount_cents;
        totalRealizedIncome += tx.amount_cents;
      } else {
        bucket.expenseSum += tx.amount_cents;
      }
      bucket.count += 1;
    } else if (
      tx.status === "pendente" &&
      tx.kind === "receita" &&
      classifyReceivableDueState(tx.due_date, today) === "atrasado"
    ) {
      overdueSum += tx.amount_cents;
      overdueCount += 1;
      if (tx.patient_id) {
        overduePatientIds.add(tx.patient_id);
      }
    }
  }

  const paymentMethodDistribution: PaymentMethodDistributionRow[] = PAYMENT_METHODS_ORDER.map(
    (method) => {
      const bucket = methodBuckets[method];
      const incomeCents = toCents(bucket.incomeSum);
      const expenseCents = toCents(bucket.expenseSum);
      const sharePercent =
        totalRealizedIncome > 0 ? Math.round((incomeCents * 100) / totalRealizedIncome) : 0;

      return {
        method,
        label: PAYMENT_METHOD_LABELS[method],
        incomeCents,
        expenseCents,
        netCents: incomeCents - expenseCents,
        count: bucket.count,
        sharePercent,
      };
    },
  );

  let draftCount = 0;
  let approvedCount = 0;
  let draftTotalSum = 0;
  let approvedTotalSum = 0;
  const discountAudit: DiscountAuditEntry[] = [];

  for (const plan of plans) {
    if (!isValidCents(plan.subtotal_cents) || !isValidCents(plan.discount_cents)) {
      throw new RangeError("Valores monetários do plano inválidos em centavos.");
    }
    if (plan.status === "rascunho") {
      draftCount += 1;
      draftTotalSum += plan.total_cents;
    } else {
      approvedCount += 1;
      approvedTotalSum += plan.total_cents;
    }

    if (plan.discount_cents > 0) {
      const discountBps =
        plan.subtotal_cents > 0
          ? Math.min(10000, Math.round((plan.discount_cents * 10000) / plan.subtotal_cents))
          : 0;
      const exceedsThreshold =
        BigInt(plan.discount_cents) * 10000n > BigInt(plan.subtotal_cents) * BigInt(thresholdBps);

      discountAudit.push({
        planId: plan.id,
        patientId: plan.patient_id,
        dentistId: plan.dentist_id,
        title: plan.title,
        status: plan.status,
        subtotalCents: plan.subtotal_cents,
        discountCents: plan.discount_cents,
        totalCents: plan.total_cents,
        discountBps,
        exceedsThreshold,
        discountReason: plan.discount_reason,
        createdAt: plan.created_at,
      });
    }
  }

  discountAudit.sort((a, b) => {
    if (a.exceedsThreshold !== b.exceedsThreshold) {
      return a.exceedsThreshold ? -1 : 1;
    }
    if (b.discountCents !== a.discountCents) {
      return b.discountCents - a.discountCents;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  const totalPlans = draftCount + approvedCount;
  const conversionRatePercent = totalPlans > 0 ? Math.round((approvedCount * 100) / totalPlans) : 0;

  return {
    paymentMethodDistribution,
    budgetConversion: {
      totalPlans,
      draftCount,
      approvedCount,
      conversionRatePercent,
      draftTotalCents: toCents(draftTotalSum),
      approvedTotalCents: toCents(approvedTotalSum),
    },
    delinquency: {
      overdueCents: toCents(overdueSum),
      overdueCount,
      overduePatientCount: overduePatientIds.size,
    },
    discountAudit,
    exceededDiscountCount: discountAudit.filter((entry) => entry.exceedsThreshold).length,
    thresholdBps,
  };
}

function getPlanItems(
  mapOrRecord: ComputeDentistCommissionsInput["planItemsByPlanId"],
  planId: ID,
): readonly TreatmentItem[] {
  if (mapOrRecord instanceof Map) {
    return mapOrRecord.get(planId) ?? [];
  }
  return (mapOrRecord as Record<ID, readonly TreatmentItem[] | undefined>)[planId] ?? [];
}

function computeProportionalCostCents(
  planTotalCostCents: number,
  txAmountCents: Cents,
  planTotalCents: Cents,
): Cents {
  if (planTotalCostCents <= 0 || txAmountCents <= 0 || planTotalCents <= 0) {
    return toCents(0);
  }
  const numerator = BigInt(planTotalCostCents) * BigInt(txAmountCents);
  const denominator = BigInt(planTotalCents);
  const rounded = Number((numerator + denominator / 2n) / denominator);
  const capped = Math.min(planTotalCostCents, rounded);
  return toCents(capped);
}

/**
 * Compute dentist net commissions strictly in integer `Cents` & `BasisPoints`:
 * - Considers ONLY paid income (`kind === "receita" && status === "pago"`) linked to `treatment_plan_id`;
 * - Deducts payment method MDR (`calculateBpsAmountCents(tx.amount_cents, mdrBps)`);
 * - Deducts proportional procedure/lab cost (`TreatmentItem.unit_cost_cents * quantity`);
 * - Applies `dentist.commission_rate_bps` over net base floored at 0 (never negative).
 */
export function computeDentistCommissions(
  input: ComputeDentistCommissionsInput,
): DentistCommissionRow[] {
  const { transactions, plans, planItemsByPlanId, dentists, policy } = input;
  const planById = new Map<ID, TreatmentPlan>(plans.map((p) => [p.id, p]));
  const eligibleDentists = dentists.filter((d) => d.roles.includes("dentista"));

  const planTotalCostById = new Map<ID, number>();
  for (const plan of plans) {
    const items = getPlanItems(planItemsByPlanId, plan.id);
    let costSum = 0;
    for (const item of items) {
      if (item.status === "cancelado") {
        continue;
      }
      const unitCost = item.unit_cost_cents ?? 0;
      if (!isValidCents(unitCost)) {
        throw new RangeError("Custo unitário de procedimento inválido em centavos.");
      }
      costSum += unitCost * item.quantity;
    }
    planTotalCostById.set(plan.id, costSum);
  }

  const accByDentistId = new Map<
    ID,
    { grossSum: number; mdrSum: number; costSum: number; paidCount: number }
  >();
  for (const dentist of eligibleDentists) {
    accByDentistId.set(dentist.id, { grossSum: 0, mdrSum: 0, costSum: 0, paidCount: 0 });
  }

  for (const tx of transactions) {
    if (tx.kind !== "receita" || tx.status !== "pago" || !tx.treatment_plan_id) {
      continue;
    }
    if (!isValidCents(tx.amount_cents)) {
      throw new RangeError("Valor de transação inválido em centavos.");
    }
    const plan = planById.get(tx.treatment_plan_id);
    if (!plan) {
      continue;
    }
    const acc = accByDentistId.get(plan.dentist_id);
    if (!acc) {
      continue;
    }

    const mdrBps = tx.payment_method ? (policy.mdr_bps_by_method[tx.payment_method] ?? 0) : 0;
    const mdrFeeCents = calculateBpsAmountCents(tx.amount_cents, mdrBps);

    let txCostCents: Cents = toCents(0);
    if (tx.treatment_item_id) {
      const items = getPlanItems(planItemsByPlanId, plan.id);
      const matchedItem = items.find(
        (item) => item.id === tx.treatment_item_id && item.status !== "cancelado",
      );
      if (matchedItem && matchedItem.unit_cost_cents) {
        txCostCents = toCents(matchedItem.unit_cost_cents * matchedItem.quantity);
      }
    } else {
      const planTotalCost = planTotalCostById.get(plan.id) ?? 0;
      txCostCents = computeProportionalCostCents(planTotalCost, tx.amount_cents, plan.total_cents);
    }

    acc.grossSum += tx.amount_cents;
    acc.mdrSum += mdrFeeCents;
    acc.costSum += txCostCents;
    acc.paidCount += 1;
  }

  return eligibleDentists
    .map((dentist): DentistCommissionRow => {
      const acc = accByDentistId.get(dentist.id) ?? {
        grossSum: 0,
        mdrSum: 0,
        costSum: 0,
        paidCount: 0,
      };
      const grossReceivedCents = toCents(acc.grossSum);
      const mdrFeeCents = toCents(acc.mdrSum);
      const procedureCostCents = toCents(acc.costSum);
      const netBaseCents = toCents(
        Math.max(0, grossReceivedCents - mdrFeeCents - procedureCostCents),
      );
      const commissionRateBps = dentist.commission_rate_bps ?? 0;
      const commissionCents = calculateBpsAmountCents(netBaseCents, commissionRateBps);

      return {
        dentistId: dentist.id,
        dentistName: dentist.full_name,
        cro: dentist.cro,
        commissionRateBps,
        paidTransactionCount: acc.paidCount,
        grossReceivedCents,
        mdrFeeCents,
        procedureCostCents,
        netBaseCents,
        commissionCents,
      };
    })
    .sort((a, b) => {
      if (b.commissionCents !== a.commissionCents) {
        return b.commissionCents - a.commissionCents;
      }
      return a.dentistName.localeCompare(b.dentistName, "pt-BR");
    });
}

export type CsvCellValue = string | number | boolean | null | undefined;

function escapeCsvCell(value: CsvCellValue): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (str.includes('"') || str.includes(";") || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generate an Excel-compatible CSV string (UTF-8 BOM `\uFEFF`, `;` delimiter, RFC 4180 quote escaping).
 */
export function buildFinanceCsv(
  rows: readonly (readonly CsvCellValue[])[],
  headers: readonly string[],
): string {
  const headerLine = headers.map(escapeCsvCell).join(";");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(";"));
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
}

const DUE_STATE_LABELS_PT: Record<ReceivableDueState, string> = {
  atrasado: "Em atraso",
  vence_hoje: "Vence hoje",
  a_vencer: "A vencer",
};

/** Build Excel-ready CSV for Accounts Receivable rows. */
export function buildReceivablesCsv(
  receivables: readonly Transaction[],
  patientNamesById: ReadonlyMap<ID, string>,
  today: LocalDate,
): string {
  const headers = [
    "Vencimento",
    "Situação",
    "Paciente",
    "Descrição",
    "Categoria",
    "Parcela",
    "Valor (BRL)",
  ];
  const rows = receivables.map((tx) => {
    const dueState = classifyReceivableDueState(tx.due_date, today);
    const patientName = tx.patient_id
      ? (patientNamesById.get(tx.patient_id) ?? "Paciente")
      : "Avulso";
    const installment =
      tx.installment_no && tx.installment_count
        ? `${tx.installment_no}/${tx.installment_count}`
        : "-";
    return [
      formatLocalDateBR(tx.due_date),
      DUE_STATE_LABELS_PT[dueState],
      patientName,
      tx.description,
      tx.category,
      installment,
      formatCentsToBRL(tx.amount_cents),
    ];
  });
  return buildFinanceCsv(rows, headers);
}

/** Build Excel-ready CSV for Realized Cashflow rows. */
export function buildCashflowCsv(
  realized: readonly Transaction[],
  patientNamesById: ReadonlyMap<ID, string>,
  timeZone: string = CLINIC_TIMEZONE,
): string {
  const headers = [
    "Pago em",
    "Tipo",
    "Descrição",
    "Categoria",
    "Paciente",
    "Meio de pagamento",
    "Valor (BRL)",
  ];
  const rows = realized.map((tx) => {
    const patientName = tx.patient_id ? (patientNamesById.get(tx.patient_id) ?? "") : "";
    const signedLabel =
      tx.kind === "receita"
        ? formatCentsToBRL(tx.amount_cents)
        : `-${formatCentsToBRL(tx.amount_cents)}`;
    return [
      tx.paid_at ? formatISODateTimeBR(tx.paid_at, timeZone) : "",
      TRANSACTION_KIND_LABELS[tx.kind],
      tx.description,
      tx.category,
      patientName,
      tx.payment_method ? PAYMENT_METHOD_LABELS[tx.payment_method] : "",
      signedLabel,
    ];
  });
  return buildFinanceCsv(rows, headers);
}

/** Trigger local browser file download for generated CSV content. */
export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
