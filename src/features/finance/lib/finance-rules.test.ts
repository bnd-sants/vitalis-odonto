import { describe, expect, it } from "vitest";
import type {
  Cents,
  ClinicFinancePolicy,
  LocalDate,
  Transaction,
  TreatmentItem,
  TreatmentPlan,
  User,
} from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import {
  buildCashflowCsv,
  buildFinanceCsv,
  buildReceivablesCsv,
  calculateBpsAmountCents,
  classifyReceivableDueState,
  computeCashflowSummary,
  computeDentistCommissions,
  computeExpectedCashClosingByMethod,
  computeFinanceBiMetrics,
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

  it("calcula valores em basis points (calculateBpsAmountCents) sem ponto flutuante e rejeita inválidos", () => {
    expect(calculateBpsAmountCents(toCents(10000), 350)).toBe(350);
    expect(calculateBpsAmountCents(toCents(3333), 350)).toBe(117);
    expect(calculateBpsAmountCents(toCents(100000), 4000)).toBe(40000);
    expect(calculateBpsAmountCents(toCents(100000), 0)).toBe(0);
    expect(calculateBpsAmountCents(toCents(100000), 10000)).toBe(100000);

    expect(() => calculateBpsAmountCents(toCents(1000), -1)).toThrow(RangeError);
    expect(() => calculateBpsAmountCents(toCents(1000), 10001)).toThrow(RangeError);
    expect(() => calculateBpsAmountCents(toCents(1000), 3.5)).toThrow(RangeError);
    expect(() => calculateBpsAmountCents(10.5 as Cents, 500)).toThrow(RangeError);
  });

  it("computa BI gerencial: formas de pagamento, conversão, inadimplência e auditoria de descontos", () => {
    const plans: TreatmentPlan[] = [
      {
        id: "plan-1",
        clinic_id: "c1",
        patient_id: "p1",
        dentist_id: "dent-1",
        created_by: "dent-1",
        title: "Reabilitação superior",
        status: "aprovado",
        subtotal_cents: toCents(100000),
        discount_cents: toCents(15000), // 15% > 10%
        discount_reason: "Pagamento à vista autorizado pela diretoria",
        total_cents: toCents(85000),
        created_at: "2026-11-10T10:00:00.000Z",
        updated_at: "2026-11-10T10:00:00.000Z",
      },
      {
        id: "plan-2",
        clinic_id: "c1",
        patient_id: "p2",
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "concluido",
        subtotal_cents: toCents(50000),
        discount_cents: toCents(5000), // exatamente 10% (não excede >)
        total_cents: toCents(45000),
        created_at: "2026-11-11T10:00:00.000Z",
        updated_at: "2026-11-11T10:00:00.000Z",
      },
      {
        id: "plan-3",
        clinic_id: "c1",
        patient_id: "p3",
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "rascunho",
        subtotal_cents: toCents(20000),
        discount_cents: toCents(0),
        total_cents: toCents(20000),
        created_at: "2026-11-12T10:00:00.000Z",
        updated_at: "2026-11-12T10:00:00.000Z",
      },
    ];

    const bi = computeFinanceBiMetrics(SAMPLE_TRANSACTIONS, plans, TODAY, {
      discountAuditThresholdBps: 1000,
    });

    // Realized income: pix=3334 (50%), cartao=3334 (50%), dinheiro=0 (0%)
    const pixRow = bi.paymentMethodDistribution.find((r) => r.method === "pix");
    const cardRow = bi.paymentMethodDistribution.find((r) => r.method === "cartao");
    const cashRow = bi.paymentMethodDistribution.find((r) => r.method === "dinheiro");
    expect(pixRow?.incomeCents).toBe(3334);
    expect(pixRow?.sharePercent).toBe(50);
    expect(cardRow?.incomeCents).toBe(3334);
    expect(cashRow?.expenseCents).toBe(1000);

    // Budget conversion: 2 approved/concluido out of 3 = 67%
    expect(bi.budgetConversion).toEqual({
      totalPlans: 3,
      draftCount: 1,
      approvedCount: 2,
      conversionRatePercent: 67,
      draftTotalCents: 20000,
      approvedTotalCents: 130000,
    });

    // Delinquency: 1 overdue tx of 5000 for p2
    expect(bi.delinquency).toEqual({
      overdueCents: 5000,
      overdueCount: 1,
      overduePatientCount: 1,
    });

    // Discount audit: 2 plans with discount > 0; only plan-1 exceeds 10%
    expect(bi.discountAudit).toHaveLength(2);
    expect(bi.exceededDiscountCount).toBe(1);
    expect(bi.discountAudit[0]?.planId).toBe("plan-1");
    expect(bi.discountAudit[0]?.exceedsThreshold).toBe(true);
    expect(bi.discountAudit[0]?.discountReason).toBe("Pagamento à vista autorizado pela diretoria");
    expect(bi.discountAudit[1]?.planId).toBe("plan-2");
    expect(bi.discountAudit[1]?.exceedsThreshold).toBe(false);
  });

  it("calcula comissões líquidas por dentista deduzindo MDR, custo proporcional de lab e piso zero", () => {
    const dentists: User[] = [
      {
        id: "dent-1",
        clinic_id: "c1",
        auth_id: "a1",
        full_name: "Dra. Camila",
        email: "camila@c1.demo",
        roles: ["dentista"],
        cro: "CRO-PA 1111",
        commission_rate_bps: 4000, // 40%
        active: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "dent-2",
        clinic_id: "c1",
        auth_id: "a2",
        full_name: "Dr. Lucas",
        email: "lucas@c1.demo",
        roles: ["dentista"],
        cro: "CRO-PA 2222",
        commission_rate_bps: 5000, // 50%
        active: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ];

    const plans: TreatmentPlan[] = [
      {
        id: "plan-a",
        clinic_id: "c1",
        patient_id: "p1",
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "aprovado",
        subtotal_cents: toCents(100000),
        discount_cents: toCents(0),
        total_cents: toCents(100000),
        created_at: "2026-11-01T10:00:00Z",
        updated_at: "2026-11-01T10:00:00Z",
      },
      {
        id: "plan-loss",
        clinic_id: "c1",
        patient_id: "p2",
        dentist_id: "dent-2",
        created_by: "dent-2",
        status: "aprovado",
        subtotal_cents: toCents(10000),
        discount_cents: toCents(0),
        total_cents: toCents(10000),
        created_at: "2026-11-01T10:00:00Z",
        updated_at: "2026-11-01T10:00:00Z",
      },
    ];

    const planItemsByPlanId = new Map<string, TreatmentItem[]>([
      [
        "plan-a",
        [
          {
            id: "item-a1",
            clinic_id: "c1",
            treatment_plan_id: "plan-a",
            procedure_code: "PROT-COR",
            procedure_name: "Coroa",
            faces: [],
            quantity: 1,
            unit_price_cents: toCents(100000),
            unit_cost_cents: toCents(30000), // R$ 300 lab cost -> R$ 150 per 50% installment
            status: "planejado",
            created_at: "2026-11-01T10:00:00Z",
          },
        ],
      ],
      [
        "plan-loss",
        [
          {
            id: "item-l1",
            clinic_id: "c1",
            treatment_plan_id: "plan-loss",
            procedure_code: "LAB-EXTRA",
            procedure_name: "Peça subsidiada",
            faces: [],
            quantity: 1,
            unit_price_cents: toCents(10000),
            unit_cost_cents: toCents(15000), // cost > gross -> floor 0
            status: "planejado",
            created_at: "2026-11-01T10:00:00Z",
          },
        ],
      ],
    ]);

    const txs: Transaction[] = [
      // Paid installment 1/2 via cartao (R$ 500,00 -> MDR 3,5% = R$ 17,50; prop cost = R$ 150,00)
      {
        id: "tx-a1",
        clinic_id: "c1",
        patient_id: "p1",
        treatment_plan_id: "plan-a",
        created_by: "rec-1",
        kind: "receita",
        status: "pago",
        description: "Parcela 1/2",
        category: "Tratamento odontológico",
        amount_cents: toCents(50000),
        due_date: "2026-11-10",
        paid_at: "2026-11-10T14:00:00Z",
        payment_method: "cartao",
        created_at: "2026-11-01T10:00:00Z",
        updated_at: "2026-11-10T14:00:00Z",
      },
      // Pending installment 2/2 MUST BE IGNORED
      {
        id: "tx-a2-pending",
        clinic_id: "c1",
        patient_id: "p1",
        treatment_plan_id: "plan-a",
        created_by: "rec-1",
        kind: "receita",
        status: "pendente",
        description: "Parcela 2/2",
        category: "Tratamento odontológico",
        amount_cents: toCents(50000),
        due_date: "2026-12-10",
        created_at: "2026-11-01T10:00:00Z",
        updated_at: "2026-11-01T10:00:00Z",
      },
      // Paid manual receita WITHOUT treatment_plan_id MUST BE IGNORED
      {
        id: "tx-manual-no-plan",
        clinic_id: "c1",
        created_by: "rec-1",
        kind: "receita",
        status: "pago",
        description: "Venda escova",
        category: "Outros",
        amount_cents: toCents(20000),
        due_date: "2026-11-10",
        paid_at: "2026-11-10T14:00:00Z",
        payment_method: "pix",
        created_at: "2026-11-10T14:00:00Z",
        updated_at: "2026-11-10T14:00:00Z",
      },
      // Paid plan where cost exceeds gross -> floor 0
      {
        id: "tx-loss",
        clinic_id: "c1",
        patient_id: "p2",
        treatment_plan_id: "plan-loss",
        created_by: "rec-1",
        kind: "receita",
        status: "pago",
        description: "Parcela 1/1",
        category: "Tratamento odontológico",
        amount_cents: toCents(10000),
        due_date: "2026-11-10",
        paid_at: "2026-11-10T14:00:00Z",
        payment_method: "pix",
        created_at: "2026-11-10T14:00:00Z",
        updated_at: "2026-11-10T14:00:00Z",
      },
    ];

    const policy: Pick<ClinicFinancePolicy, "mdr_bps_by_method"> = {
      mdr_bps_by_method: { pix: 0, cartao: 350, dinheiro: 0 },
    };

    const rows = computeDentistCommissions({
      transactions: txs,
      plans,
      planItemsByPlanId,
      dentists,
      policy,
    });

    expect(rows).toHaveLength(2);
    // Dra. Camila: gross=50000, mdr=1750, cost=15000 -> netBase=33250 -> 40% = 13300
    expect(rows[0]).toMatchObject({
      dentistId: "dent-1",
      paidTransactionCount: 1,
      grossReceivedCents: 50000,
      mdrFeeCents: 1750,
      procedureCostCents: 15000,
      netBaseCents: 33250,
      commissionRateBps: 4000,
      commissionCents: 13300,
    });

    // Dr. Lucas: gross=10000, mdr=0, cost=15000 -> netBase floored to 0 -> commission=0
    expect(rows[1]).toMatchObject({
      dentistId: "dent-2",
      grossReceivedCents: 10000,
      procedureCostCents: 15000,
      netBaseCents: 0,
      commissionCents: 0,
    });
  });

  it("calcula esperado determinístico de fechamento de caixa e gera CSV compatível com Excel", () => {
    const closingExpected = computeExpectedCashClosingByMethod(SAMPLE_TRANSACTIONS, "2026-11-22");
    expect(closingExpected).toEqual({
      expectedByMethodCents: { pix: 3334, cartao: 0, dinheiro: 0 },
      expectedTotalCents: 3334,
      paidExpenseTotalCents: 1000,
      paidIncomeCount: 1,
    });

    const csv = buildFinanceCsv(
      [
        ['Cliente "VIP"; Centro', "R$ 150,00"],
        ["Linha simples", "R$ 40,00"],
      ],
      ["Descrição", "Valor"],
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe(
      '\uFEFFDescrição;Valor\r\n"Cliente ""VIP""; Centro";R$ 150,00\r\nLinha simples;R$ 40,00',
    );

    const names = new Map([["p1", "Maria"]]);
    const receivablesCsv = buildReceivablesCsv(
      selectReceivables(SAMPLE_TRANSACTIONS, { today: TODAY }),
      names,
      TODAY,
    );
    expect(receivablesCsv.startsWith("\uFEFFVencimento;Situação;")).toBe(true);
    expect(receivablesCsv).toContain("Parcela atrasada");

    const cashflowCsv = buildCashflowCsv(selectRealizedCashflow(SAMPLE_TRANSACTIONS), names);
    expect(cashflowCsv.startsWith("\uFEFFPago em;Tipo;")).toBe(true);
    expect(cashflowCsv).toContain("Insumos clínicos");
  });
});
