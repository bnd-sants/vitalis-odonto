import { describe, expect, it } from "vitest";
import type { ToothFDI, TreatmentItem, TreatmentPlan } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import {
  addMonthsToLocalDate,
  buildInstallments,
  calculateDiscountBps,
  calculateTotals,
  derivePlanStatusAfterItemChange,
  exceedsDiscountAuditThreshold,
  formatBpsToPercent,
  groupPlansForComparison,
  selectNextSchedulableItems,
} from "@/features/treatment-plans/lib/budget-rules";

describe("budget-rules (totais, parcelas em centavos, auditoria de desconto e transições)", () => {
  it("calcula subtotal, desconto e total líquido em centavos ignorando itens cancelados", () => {
    const totals = calculateTotals(
      [
        { quantity: 2, unit_price_cents: toCents(15000), status: "planejado" },
        { quantity: 1, unit_price_cents: toCents(22050), status: "em_execucao" },
        { quantity: 3, unit_price_cents: toCents(9900), status: "cancelado" },
      ],
      toCents(2050),
    );

    expect(totals.activeItemCount).toBe(2);
    expect(totals.subtotal_cents).toBe(52050);
    expect(totals.discount_cents).toBe(2050);
    expect(totals.total_cents).toBe(50000);
  });

  it("rejeita desconto maior que o subtotal ou floats em centavos", () => {
    expect(() =>
      calculateTotals([{ quantity: 1, unit_price_cents: toCents(10000) }], toCents(10001)),
    ).toThrow(RangeError);

    expect(() =>
      calculateTotals(
        [{ quantity: 1, unit_price_cents: 100.5 as ReturnType<typeof toCents> }],
        toCents(0),
      ),
    ).toThrow(RangeError);
  });

  it("avalia teto auditável de desconto em aritmética inteira pura sem float", () => {
    // Exatamente 10,00% (1000 bps) não excede
    expect(exceedsDiscountAuditThreshold(toCents(10000), toCents(1000), 1000)).toBe(false);
    // 1 centavo acima de 10% excede
    expect(exceedsDiscountAuditThreshold(toCents(10000), toCents(1001), 1000)).toBe(true);
    // Valores ímpares (30 de 300 = 10% exato; 31 de 300 > 10%)
    expect(exceedsDiscountAuditThreshold(toCents(300), toCents(30), 1000)).toBe(false);
    expect(exceedsDiscountAuditThreshold(toCents(300), toCents(31), 1000)).toBe(true);
    // Teto 0 bps exige justificativa para qualquer desconto > 0
    expect(exceedsDiscountAuditThreshold(toCents(5000), toCents(1), 0)).toBe(true);
    expect(exceedsDiscountAuditThreshold(toCents(5000), toCents(0), 0)).toBe(false);
    // Teto customizado 5% (500 bps)
    expect(exceedsDiscountAuditThreshold(toCents(20000), toCents(1000), 500)).toBe(false);
    expect(exceedsDiscountAuditThreshold(toCents(20000), toCents(1001), 500)).toBe(true);

    expect(calculateDiscountBps(toCents(10000), toCents(1001))).toBe(1001);
    expect(calculateDiscountBps(toCents(15001), toCents(5000))).toBe(3333);
    expect(formatBpsToPercent(1000)).toBe("10,00%");
    expect(formatBpsToPercent(1250)).toBe("12,50%");
    expect(formatBpsToPercent(3333)).toBe("33,33%");
  });

  it("agrupa planos com mesmo comparison_group_id quando há 2+ opções", () => {
    const basePlan: TreatmentPlan = {
      id: "p1",
      clinic_id: "c1",
      patient_id: "pat1",
      dentist_id: "d1",
      created_by: "d1",
      status: "rascunho",
      subtotal_cents: toCents(10000),
      discount_cents: toCents(0),
      total_cents: toCents(10000),
      created_at: "2026-11-20T10:00:00Z",
      updated_at: "2026-11-20T10:00:00Z",
    };

    const grouped = groupPlansForComparison([
      { plan: { ...basePlan, id: "p-solo", created_at: "2026-11-22T10:00:00Z" } },
      {
        plan: {
          ...basePlan,
          id: "p-b",
          title: "Opção B",
          comparison_group_id: "grp-1",
          created_at: "2026-11-21T12:00:00Z",
        },
      },
      {
        plan: {
          ...basePlan,
          id: "p-a",
          title: "Opção A",
          comparison_group_id: "grp-1",
          created_at: "2026-11-21T10:00:00Z",
        },
      },
      {
        plan: {
          ...basePlan,
          id: "p-orphan-group",
          comparison_group_id: "grp-single",
          created_at: "2026-11-19T10:00:00Z",
        },
      },
    ]);

    expect(grouped).toHaveLength(3);
    expect(grouped[0]).toMatchObject({ kind: "single" });
    expect(grouped[1]).toMatchObject({ kind: "comparison", groupId: "grp-1" });
    if (grouped[1]?.kind === "comparison") {
      expect(grouped[1].plans.map((p) => p.plan.id)).toEqual(["p-a", "p-b"]);
    }
    expect(grouped[2]).toMatchObject({ kind: "single" });
  });

  it("gera n=1 e múltiplas parcelas absorvendo resto nas primeiras parcelas", () => {
    const single = buildInstallments({
      total_cents: toCents(15000),
      installment_count: 1,
      first_due_date: "2026-11-25",
    });
    expect(single).toEqual([
      {
        installment_no: 1,
        installment_count: 1,
        amount_cents: 15000,
        due_date: "2026-11-25",
        is_down_payment: false,
      },
    ]);

    const threeWithOneCentRemainder = buildInstallments({
      total_cents: toCents(10000),
      installment_count: 3,
      first_due_date: "2026-01-31",
    });
    expect(threeWithOneCentRemainder.map((p) => p.amount_cents)).toEqual([3334, 3333, 3333]);
    expect(threeWithOneCentRemainder.map((p) => p.due_date)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
    ]);

    const threeWithTwoCentsRemainder = buildInstallments({
      total_cents: toCents(10001),
      installment_count: 3,
      first_due_date: "2026-11-25",
    });
    expect(threeWithTwoCentsRemainder.map((p) => p.amount_cents)).toEqual([3334, 3334, 3333]);
    expect(threeWithTwoCentsRemainder.reduce((s, p) => s + p.amount_cents, 0)).toBe(10001);
  });

  it("modela entrada como parcela 1 e divide restante com resto em centavos", () => {
    const withDownPayment = buildInstallments({
      total_cents: toCents(10001),
      installment_count: 3,
      first_due_date: "2026-11-25",
      down_payment_cents: toCents(3000),
    });

    expect(withDownPayment).toEqual([
      {
        installment_no: 1,
        installment_count: 3,
        amount_cents: 3000,
        due_date: "2026-11-25",
        is_down_payment: true,
      },
      {
        installment_no: 2,
        installment_count: 3,
        amount_cents: 3501,
        due_date: "2026-12-25",
        is_down_payment: false,
      },
      {
        installment_no: 3,
        installment_count: 3,
        amount_cents: 3500,
        due_date: "2027-01-25",
        is_down_payment: false,
      },
    ]);

    expect(() =>
      buildInstallments({
        total_cents: toCents(10000),
        installment_count: 2,
        first_due_date: "2026-11-25",
        due_dates: ["2026-11-25", "2026-11-25"],
      }),
    ).toThrow(RangeError);

    expect(addMonthsToLocalDate("2024-01-31", 1)).toBe("2024-02-29");
  });

  it("deriva transições do plano e filtra fila de itens pendentes para recepção", () => {
    expect(
      derivePlanStatusAfterItemChange("aprovado", [
        { status: "em_execucao" },
        { status: "planejado" },
      ]),
    ).toBe("em_execucao");

    expect(
      derivePlanStatusAfterItemChange("em_execucao", [
        { status: "concluido" },
        { status: "cancelado" },
      ]),
    ).toBe("concluido");

    const approvedPlan: TreatmentPlan = {
      id: "p1",
      clinic_id: "c1",
      patient_id: "pat1",
      dentist_id: "d1",
      created_by: "d1",
      status: "aprovado",
      subtotal_cents: toCents(10000),
      discount_cents: toCents(0),
      total_cents: toCents(10000),
      created_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    };
    const draftPlan: TreatmentPlan = { ...approvedPlan, id: "p2", status: "rascunho" };

    const items: TreatmentItem[] = [
      {
        id: "i1",
        clinic_id: "c1",
        treatment_plan_id: "p1",
        procedure_code: "REST-RES",
        procedure_name: "Restauração",
        tooth_fdi: "16" as ToothFDI,
        faces: ["O/I"],
        quantity: 1,
        unit_price_cents: toCents(5000),
        status: "planejado",
        created_at: "2026-11-20T00:00:00Z",
      },
      {
        id: "i2",
        clinic_id: "c1",
        treatment_plan_id: "p1",
        procedure_code: "PROF-LIMP",
        procedure_name: "Profilaxia",
        faces: [],
        quantity: 1,
        unit_price_cents: toCents(5000),
        status: "concluido",
        created_at: "2026-11-20T00:00:00Z",
      },
    ];

    const queue = selectNextSchedulableItems([
      { plan: approvedPlan, items },
      {
        plan: draftPlan,
        items: [{ ...items[0], id: "i3", treatment_plan_id: "p2", status: "planejado" }],
      },
    ]);
    expect(queue).toHaveLength(1);
    expect(queue[0]?.item.id).toBe("i1");
  });
});
