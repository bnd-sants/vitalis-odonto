import { describe, expect, it } from "vitest";
import type { ToothFDI, TreatmentItem, TreatmentPlan } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import {
  addMonthsToLocalDate,
  buildInstallments,
  calculateTotals,
  derivePlanStatusAfterItemChange,
  selectNextSchedulableItems,
} from "@/features/treatment-plans/lib/budget-rules";

describe("budget-rules (totais, parcelas em centavos e transições)", () => {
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
