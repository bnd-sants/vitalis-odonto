import type {
  Cents,
  ID,
  LocalDate,
  TreatmentItem,
  TreatmentItemStatus,
  TreatmentPlan,
  TreatmentPlanStatus,
} from "@/shared/types/domain";
import { isValidLocalDate, parseLocalDateParts } from "@/shared/lib/date";
import { isValidCents, toCents } from "@/shared/lib/money";

export interface PricedBudgetItem {
  quantity: number;
  unit_price_cents: Cents;
  status?: TreatmentItemStatus;
}

export interface BudgetTotals {
  subtotal_cents: Cents;
  discount_cents: Cents;
  total_cents: Cents;
  activeItemCount: number;
}

export interface BuildInstallmentsParams {
  total_cents: Cents;
  installment_count: number;
  first_due_date: LocalDate;
  due_dates?: readonly LocalDate[];
  down_payment_cents?: Cents;
}

export interface PlannedInstallment {
  installment_no: number;
  installment_count: number;
  amount_cents: Cents;
  due_date: LocalDate;
  is_down_payment: boolean;
}

export interface SchedulableTreatmentItem {
  plan_id: ID;
  plan_status: TreatmentPlanStatus;
  dentist_id: ID;
  item: TreatmentItem;
}

const PLAN_TRANSITIONS: Record<TreatmentPlanStatus, readonly TreatmentPlanStatus[]> = {
  rascunho: ["aprovado"],
  aprovado: ["em_execucao", "concluido"],
  em_execucao: ["concluido"],
  concluido: [],
};

const ITEM_TRANSITIONS: Record<TreatmentItemStatus, readonly TreatmentItemStatus[]> = {
  planejado: ["em_execucao", "concluido", "cancelado"],
  em_execucao: ["concluido", "cancelado"],
  concluido: [],
  cancelado: [],
};

/**
 * Pure calculation of subtotal, discount, and net total in safe integer `Cents` (OR-02).
 * Cancelled items are excluded from totals.
 */
export function calculateTotals(
  items: readonly PricedBudgetItem[],
  discountCents: Cents,
): BudgetTotals {
  if (!isValidCents(discountCents)) {
    throw new RangeError("Desconto em centavos deve ser inteiro não negativo.");
  }

  let subtotalSum = 0;
  let activeItemCount = 0;

  for (const item of items) {
    if (item.status === "cancelado") {
      continue;
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError("Quantidade do item deve ser inteiro maior que zero.");
    }
    if (!isValidCents(item.unit_price_cents)) {
      throw new RangeError("Preço unitário em centavos deve ser inteiro não negativo.");
    }

    const lineTotal = item.quantity * item.unit_price_cents;
    if (!Number.isSafeInteger(lineTotal)) {
      throw new RangeError("Estouro numérico ao calcular subtotal do item.");
    }
    subtotalSum += lineTotal;
    activeItemCount += 1;
  }

  const subtotal_cents = toCents(subtotalSum);
  if (discountCents > subtotal_cents) {
    throw new RangeError("O desconto não pode ser maior que o subtotal do orçamento.");
  }

  const total_cents = toCents(subtotal_cents - discountCents);
  return {
    subtotal_cents,
    discount_cents: discountCents,
    total_cents,
    activeItemCount,
  };
}

/** Add calendar months to a `LocalDate` clamping month-end days cleanly (no timezone drift). */
export function addMonthsToLocalDate(date: LocalDate, months: number): LocalDate {
  const parts = parseLocalDateParts(date);
  if (!parts) {
    throw new RangeError(`Data base inválida para parcelas: "${date}".`);
  }
  const zeroBasedMonth = parts.month - 1 + months;
  const targetYear = parts.year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = (((zeroBasedMonth % 12) + 12) % 12) + 1;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(parts.day, lastDayOfTargetMonth);

  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}` as LocalDate;
}

/**
 * Pure integer installment splitter (FI-01 / FI-02):
 * - First `remainder` installments absorb +1 centavo so `Σ amount_cents === total_cents`
 * - Optional down payment (`entrada`) is modeled as installment 1 (`installment_no = 1`)
 * - All due dates are strictly ascending `LocalDate` strings
 */
export function buildInstallments({
  total_cents,
  installment_count,
  first_due_date,
  due_dates,
  down_payment_cents,
}: BuildInstallmentsParams): PlannedInstallment[] {
  if (!isValidCents(total_cents) || total_cents <= 0) {
    throw new RangeError("O valor total líquido para parcelamento deve ser maior que zero.");
  }
  if (!Number.isInteger(installment_count) || installment_count < 1) {
    throw new RangeError("A quantidade de parcelas deve ser um inteiro maior ou igual a 1.");
  }
  if (!isValidLocalDate(first_due_date)) {
    throw new RangeError("Data de vencimento inicial inválida.");
  }

  const resolvedDueDates: LocalDate[] = due_dates
    ? [...due_dates]
    : Array.from({ length: installment_count }, (_, idx) =>
        addMonthsToLocalDate(first_due_date, idx),
      );

  if (resolvedDueDates.length !== installment_count) {
    throw new RangeError("A quantidade de datas de vencimento deve corresponder às parcelas.");
  }

  for (let i = 0; i < resolvedDueDates.length; i += 1) {
    const current = resolvedDueDates[i];
    if (!isValidLocalDate(current)) {
      throw new RangeError(`Data de vencimento inválida na parcela ${i + 1}.`);
    }
    if (i > 0 && current <= resolvedDueDates[i - 1]) {
      throw new RangeError(
        "As datas de vencimento das parcelas devem ser estritamente crescentes.",
      );
    }
  }

  const downPayment = down_payment_cents ?? toCents(0);
  if (!isValidCents(downPayment)) {
    throw new RangeError("Valor de entrada em centavos inválido.");
  }

  const result: PlannedInstallment[] = [];

  if (downPayment > 0) {
    if (installment_count === 1) {
      if (downPayment !== total_cents) {
        throw new RangeError("Em parcela única com entrada, a entrada deve ser igual ao total.");
      }
      result.push({
        installment_no: 1,
        installment_count: 1,
        amount_cents: total_cents,
        due_date: resolvedDueDates[0],
        is_down_payment: true,
      });
    } else {
      const remainingCents = total_cents - downPayment;
      const remainingCount = installment_count - 1;
      if (remainingCents < remainingCount) {
        throw new RangeError(
          "A entrada deixa saldo insuficiente para manter todas as parcelas restantes acima de zero.",
        );
      }

      result.push({
        installment_no: 1,
        installment_count,
        amount_cents: downPayment,
        due_date: resolvedDueDates[0],
        is_down_payment: true,
      });

      const base = Math.floor(remainingCents / remainingCount);
      const remainder = remainingCents % remainingCount;
      for (let i = 0; i < remainingCount; i += 1) {
        result.push({
          installment_no: i + 2,
          installment_count,
          amount_cents: toCents(base + (i < remainder ? 1 : 0)),
          due_date: resolvedDueDates[i + 1],
          is_down_payment: false,
        });
      }
    }
  } else {
    if (total_cents < installment_count) {
      throw new RangeError(
        "Valor total insuficiente para dividir na quantidade de parcelas informada.",
      );
    }
    const base = Math.floor(total_cents / installment_count);
    const remainder = total_cents % installment_count;
    for (let i = 0; i < installment_count; i += 1) {
      result.push({
        installment_no: i + 1,
        installment_count,
        amount_cents: toCents(base + (i < remainder ? 1 : 0)),
        due_date: resolvedDueDates[i],
        is_down_payment: false,
      });
    }
  }

  const sum = result.reduce((acc, item) => acc + item.amount_cents, 0);
  if (sum !== total_cents) {
    throw new Error("Erro de reconciliação ao gerar parcelas.");
  }

  return result;
}

export function canEditPlan(status: TreatmentPlanStatus): boolean {
  return status === "rascunho";
}

export function canTransitionPlanStatus(
  from: TreatmentPlanStatus,
  to: TreatmentPlanStatus,
): boolean {
  return PLAN_TRANSITIONS[from].includes(to);
}

export function canTransitionItemStatus(
  from: TreatmentItemStatus,
  to: TreatmentItemStatus,
): boolean {
  return ITEM_TRANSITIONS[from].includes(to);
}

/**
 * Derive updated `TreatmentPlanStatus` after an item execution change (OR-03 / 04-dados.md).
 * Completion requires >= 1 active item and all active items `concluido`.
 */
export function derivePlanStatusAfterItemChange(
  currentStatus: TreatmentPlanStatus,
  items: readonly Pick<TreatmentItem, "status">[],
): TreatmentPlanStatus {
  if (currentStatus === "rascunho") {
    return "rascunho";
  }
  const activeItems = items.filter((item) => item.status !== "cancelado");
  if (activeItems.length === 0) {
    return currentStatus;
  }
  if (activeItems.every((item) => item.status === "concluido")) {
    return "concluido";
  }
  if (activeItems.some((item) => item.status === "em_execucao" || item.status === "concluido")) {
    return "em_execucao";
  }
  return "aprovado";
}

/** Return upcoming schedulable items (`planejado` / `em_execucao`) for reception (OR-07). */
export function selectNextSchedulableItems(
  plans: ReadonlyArray<{ plan: TreatmentPlan; items: readonly TreatmentItem[] }>,
): SchedulableTreatmentItem[] {
  const queue: SchedulableTreatmentItem[] = [];
  for (const { plan, items } of plans) {
    if (plan.status !== "aprovado" && plan.status !== "em_execucao") {
      continue;
    }
    for (const item of items) {
      if (item.status === "planejado" || item.status === "em_execucao") {
        queue.push({
          plan_id: plan.id,
          plan_status: plan.status,
          dentist_id: plan.dentist_id,
          item,
        });
      }
    }
  }
  return queue;
}
