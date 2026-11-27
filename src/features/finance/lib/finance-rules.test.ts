import { describe, expect, it } from "vitest";
import type { Cents, LocalDate, Transaction } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import {
  classifyReceivableDueState,
  computeCashflowSummary,
  reconcilePlanFinancials,
  selectRealizedCashflow,
  selectReceivables,
  summarizeReceivables,
} from "@/features/finance/lib/finance-rules";

const TODAY: LocalDate = "2026-11-22";

const SAMPLE_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-paid-late-utc",
    clinic_id: "c1",
    patient_id: "p1",
    treatment_plan_id: "plan-1",
    created_by: "rec-1",
    kind: "receita",
    status: "pago",
    description: "Parcela 1/3 — Plano",
    category: "Tratamento odontológico",
    amount_cents: toCents(3334),
    due_date: "2026-11-22",
    // 2026-11-23T01:30:00Z = 2026-11-22 22:30 BRT (America/Sao_Paulo)
    paid_at: "2026-11-23T01:30:00.000Z",
    payment_method: "pix",
    installment_no: 1,
    installment_count: 3,
    created_at: "2026-11-20T12:00:00.000Z",
    updated_at: "2026-11-23T01:30:00.000Z",
  },
  {
    id: "tx-expense-same-day",
    clinic_id: "c1",
    created_by: "rec-1",
    kind: "despesa",
    status: "pago",
    description: "Insumos clínicos",
    category: "Materiais e insumos",
    amount_cents: toCents(1000),
    due_date: "2026-11-22",
    paid_at: "2026-11-22T18:00:00.000Z",
    payment_method: "dinheiro",
    created_at: "2026-11-22T18:00:00.000Z",
    updated_at: "2026-11-22T18:00:00.000Z",
  },
  {
    id: "tx-paid-next-day",
    clinic_id: "c1",
    patient_id: "p1",
    treatment_plan_id: "plan-1",
    created_by: "rec-1",
    kind: "receita",
    status: "pago",
    description: "Parcela 2/3 — Plano",
    category: "Tratamento odontológico",
    amount_cents: toCents(3334),
    due_date: "2026-12-22",
    // 2026-11-23T04:00:00Z = 2026-11-23 01:00 BRT
    paid_at: "2026-11-23T04:00:00.000Z",
    payment_method: "cartao",
    installment_no: 2,
    installment_count: 3,
    created_at: "2026-11-20T12:00:00.000Z",
    updated_at: "2026-11-23T04:00:00.000Z",
  },
  {
    id: "tx-pending-overdue",
    clinic_id: "c1",
    patient_id: "p2",
    created_by: "rec-1",
    kind: "receita",
    status: "pendente",
    description: "Parcela atrasada",
    category: "Tratamento odontológico",
    amount_cents: toCents(5000),
    due_date: "2026-11-15",
    created_at: "2026-11-01T12:00:00.000Z",
    updated_at: "2026-11-01T12:00:00.000Z",
  },
  {
    id: "tx-pending-plan1-inst3",
    clinic_id: "c1",
    patient_id: "p1",
    treatment_plan_id: "plan-1",
    created_by: "rec-1",
    kind: "receita",
    status: "pendente",
    description: "Parcela 3/3 — Plano",
    category: "Tratamento odontológico",
    amount_cents: toCents(3333),
    due_date: "2027-01-22",
    installment_no: 3,
    installment_count: 3,
    created_at: "2026-11-20T12:00:00.000Z",
    updated_at: "2026-11-20T12:00:00.000Z",
  },
  {
    id: "tx-cancelled-ignored",
    clinic_id: "c1",
    patient_id: "p1",
    created_by: "rec-1",
    kind: "receita",
    status: "cancelado",
    description: "Cobrança duplicada cancelada",
    category: "Ajuste de receita",
    amount_cents: toCents(99900),
    due_date: "2026-11-22",
    paid_at: "2026-11-22T15:00:00.000Z",
    payment_method: "pix",
    cancelled_at: "2026-11-22T16:00:00.000Z",
    cancel_reason: "Lançamento duplicado",
    created_at: "2026-11-22T15:00:00.000Z",
    updated_at: "2026-11-22T16:00:00.000Z",
  },
];

describe("finance-rules (caixa realizado, pendentes, virada de dia local e reconciliação)", () => {
  it("exclui pendentes e cancelados do caixa realizado e agrupa por data local de paid_at", () => {
    const realized = selectRealizedCashflow(SAMPLE_TRANSACTIONS);
    expect(realized.map((t) => t.id)).toEqual([
      "tx-paid-next-day",
      "tx-paid-late-utc",
      "tx-expense-same-day",
    ]);

    const summary = computeCashflowSummary(SAMPLE_TRANSACTIONS);
    expect(summary.paidCount).toBe(3);
    expect(summary.totalIncomeCents).toBe(6668);
    expect(summary.totalExpenseCents).toBe(1000);
    expect(summary.netBalanceCents).toBe(5668);
    expect(summary.daily).toEqual([
      {
        date: "2026-11-23",
        incomeCents: 3334 as Cents,
        expenseCents: 0 as Cents,
        netBalanceCents: 3334,
        count: 1,
      },
      {
        date: "2026-11-22",
        incomeCents: 3334 as Cents,
        expenseCents: 1000 as Cents,
        netBalanceCents: 2334,
        count: 2,
      },
    ]);
  });

  it("filtra e sumariza contas a receber pendentes por vencimento", () => {
    expect(classifyReceivableDueState("2026-11-21", TODAY)).toBe("atrasado");
    expect(classifyReceivableDueState("2026-11-22", TODAY)).toBe("vence_hoje");
    expect(classifyReceivableDueState("2026-11-23", TODAY)).toBe("a_vencer");

    const allPending = selectReceivables(SAMPLE_TRANSACTIONS, { today: TODAY });
    expect(allPending.map((t) => t.id)).toEqual(["tx-pending-overdue", "tx-pending-plan1-inst3"]);

    const onlyOverdue = selectReceivables(SAMPLE_TRANSACTIONS, {
      today: TODAY,
      dueState: "atrasado",
    });
    expect(onlyOverdue.map((t) => t.id)).toEqual(["tx-pending-overdue"]);

    const summary = summarizeReceivables(allPending, TODAY);
    expect(summary.totalPendingCents).toBe(8333);
    expect(summary.overdueCents).toBe(5000);
    expect(summary.upcomingCents).toBe(3333);
    expect(summary.overdueCount).toBe(1);
  });

  it("reconcilia plano, parcelas pagas e pendentes ao centavo", () => {
    const planTxs = SAMPLE_TRANSACTIONS.filter((t) => t.treatment_plan_id === "plan-1");
    const rec = reconcilePlanFinancials(toCents(10001), planTxs);

    expect(rec).toEqual({
      planTotalCents: 10001,
      billedCents: 10001,
      paidCents: 6668,
      pendingCents: 3333,
      cancelledCents: 0,
      isReconciled: true,
    });

    const broken = reconcilePlanFinancials(toCents(10002), planTxs);
    expect(broken.isReconciled).toBe(false);
  });
});
