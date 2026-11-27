import type {
  Cents,
  ID,
  LocalDate,
  PaymentMethod,
  Transaction,
  TransactionKind,
} from "@/shared/types/domain";
import { CLINIC_TIMEZONE, isoToLocalDate } from "@/shared/lib/date";
import { isValidCents, toCents } from "@/shared/lib/money";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "PIX",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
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
