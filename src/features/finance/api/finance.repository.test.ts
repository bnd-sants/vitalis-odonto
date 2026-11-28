import { describe, expect, it } from "vitest";
import type {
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
import { createDemoClinicConfigStore } from "@/shared/api/demo-clinic-config-store";
import { createDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import { createDemoPlansStore } from "@/shared/api/demo-plans-store";
import { createDemoTransactionsStore } from "@/shared/api/demo-transactions-store";
import { toCents } from "@/shared/lib/money";
import {
  FINANCE_REPOSITORY_MODE,
  createInMemoryFinanceRepository,
} from "@/features/finance/api/finance.repository";

const DENTIST: User = {
  id: "dent-1",
  clinic_id: "clinic-a",
  auth_id: "auth-d1",
  full_name: "Dra. Camila",
  email: "camila@a.demo",
  roles: ["dentista"],
  cro: "CRO-PA 4120",
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const RECEPTIONIST: User = {
  id: "rec-1",
  clinic_id: "clinic-a",
  auth_id: "auth-r1",
  full_name: "Ana Recepção",
  email: "ana@a.demo",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const GESTOR: User = {
  id: "gest-1",
  clinic_id: "clinic-a",
  auth_id: "auth-g1",
  full_name: "Marcos Gestor",
  email: "marcos@a.demo",
  roles: ["gestor"],
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const OTHER_CLINIC_GESTOR: User = {
  ...GESTOR,
  id: "gest-b",
  clinic_id: "clinic-b",
};

const PATIENT_A: Patient = {
  id: "pat-1",
  clinic_id: "clinic-a",
  created_by: "rec-1",
  full_name: "Mariana Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const SEED_PENDING: Transaction = {
  id: "tx-1",
  clinic_id: "clinic-a",
  patient_id: PATIENT_A.id,
  treatment_plan_id: "plan-1",
  created_by: "dent-1",
  kind: "receita",
  status: "pendente",
  description: "Parcela 1/2 — Plano de tratamento",
  category: "Tratamento odontológico",
  amount_cents: toCents(15000),
  due_date: "2026-11-25",
  installment_no: 1,
  installment_count: 2,
  created_at: "2026-11-20T12:00:00.000Z",
  updated_at: "2026-11-20T12:00:00.000Z",
};

function makeRepo(initial: Transaction[] = [SEED_PENDING]) {
  const store = createDemoTransactionsStore(initial);
  const repo = createInMemoryFinanceRepository({
    transactionsStore: store,
    getPatientById: async (actor, id) =>
      actor.user.clinic_id === PATIENT_A.clinic_id && id === PATIENT_A.id ? PATIENT_A : null,
    nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
  });
  return { repo, store };
}

describe("InMemoryFinanceRepository (baixa obrigatória, cancelamento auditável, RBAC e tenant)", () => {
  it("mantém marcador explícito de modo DEMO", () => {
    expect(FINANCE_REPOSITORY_MODE).toBe(REPOSITORY_MODE);
  });

  it("exige baixa integral com método válido e rejeita tentativa parcial ou duplicada", async () => {
    const { repo } = makeRepo();

    // Baixa parcial / campo extra rejeitado pela validação
    await expect(
      repo.settleTransaction({ user: RECEPTIONIST }, "tx-1", {
        payment_method: "pix",
        amount_cents: 5000,
      } as unknown as { payment_method: "pix" }),
    ).rejects.toBeInstanceOf(ValidationError);

    const settled = await repo.settleTransaction({ user: RECEPTIONIST }, "tx-1", {
      payment_method: "pix",
    });

    expect(settled.status).toBe("pago");
    expect(settled.amount_cents).toBe(15000);
    expect(settled.payment_method).toBe("pix");
    expect(settled.paid_at).toBe("2026-11-22T15:00:00.000Z");

    // Re-baixa em título já pago é bloqueada
    await expect(
      repo.settleTransaction({ user: RECEPTIONIST }, "tx-1", { payment_method: "dinheiro" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("valida lançamentos manuais e preserva histórico em cancelamento auditável sem hard delete", async () => {
    const { repo, store } = makeRepo();

    await expect(
      repo.createManualTransaction(
        { user: RECEPTIONIST },
        {
          kind: "despesa",
          description: "Material",
          category: "Materiais e insumos",
          amount_cents: 0,
          due_date: "2026-11-22",
          mark_as_paid: false,
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      repo.createManualTransaction(
        { user: RECEPTIONIST },
        {
          kind: "receita",
          description: "Consulta paciente externo",
          category: "Consulta avulsa",
          amount_cents: 10000,
          due_date: "2026-11-22",
          patient_id: "pat-outra-clinica",
          mark_as_paid: true,
          payment_method: "cartao",
        },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);

    const manual = await repo.createManualTransaction(
      { user: RECEPTIONIST },
      {
        kind: "despesa",
        description: "Compra de resina e ácido fosfórico",
        category: "Materiais e insumos",
        amount_cents: 8550,
        due_date: "2026-11-22",
        mark_as_paid: true,
        payment_method: "cartao",
      },
    );
    expect(manual.status).toBe("pago");
    expect(manual.paid_at).toBe("2026-11-22T15:00:00.000Z");

    await expect(
      repo.cancelTransaction({ user: GESTOR }, manual.id, { cancel_reason: "abc" }),
    ).rejects.toBeInstanceOf(ValidationError);

    const cancelled = await repo.cancelTransaction({ user: GESTOR }, manual.id, {
      cancel_reason: "Nota fiscal substituída pelo fornecedor",
    });
    expect(cancelled.status).toBe("cancelado");
    expect(cancelled.cancel_reason).toBe("Nota fiscal substituída pelo fornecedor");
    expect(cancelled.cancelled_at).toBe("2026-11-22T15:00:00.000Z");

    // Registro continua no ledger (sem hard delete)
    const persisted = store.findById("clinic-a", manual.id);
    expect(persisted?.status).toBe("cancelado");
  });

  it("aplica RBAC estrito e isolamento cross-tenant", async () => {
    const { repo } = makeRepo();

    // Dentista sem papel gestor/recepcionista não acessa nem altera financeiro
    await expect(repo.listTransactions({ user: DENTIST })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      repo.settleTransaction({ user: DENTIST }, "tx-1", { payment_method: "dinheiro" }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Recepcionista dá baixa, mas NÃO pode cancelar registro financeiro
    await expect(
      repo.cancelTransaction({ user: RECEPTIONIST }, "tx-1", {
        cancel_reason: "Tentativa sem perfil gestor",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Outro tenant não enxerga nem altera dados da clinic-a
    expect(await repo.listTransactions({ user: OTHER_CLINIC_GESTOR })).toEqual([]);
    await expect(
      repo.cancelTransaction({ user: OTHER_CLINIC_GESTOR }, "tx-1", {
        cancel_reason: "Tentativa cross-tenant",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("valida vínculo manual com plano/item e coerência com paciente/tenant (P1-04)", async () => {
    const store = createDemoTransactionsStore([]);
    const repo = createInMemoryFinanceRepository({
      transactionsStore: store,
      getPatientById: async (actor, id) =>
        actor.user.clinic_id === PATIENT_A.clinic_id && id === PATIENT_A.id ? PATIENT_A : null,
      getTreatmentPlanById: async (actor, planId) =>
        actor.user.clinic_id === "clinic-a" && planId === "plan-1"
          ? {
              plan: { id: "plan-1", clinic_id: "clinic-a", patient_id: PATIENT_A.id },
              items: [{ id: "item-1", clinic_id: "clinic-a" }],
            }
          : null,
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    await expect(
      repo.createManualTransaction(
        { user: RECEPTIONIST },
        {
          kind: "receita",
          description: "Item órfão",
          category: "Procedimento avulso",
          amount_cents: 5000,
          due_date: "2026-11-22",
          treatment_item_id: "item-1",
          mark_as_paid: false,
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      repo.createManualTransaction(
        { user: RECEPTIONIST },
        {
          kind: "receita",
          description: "Plano inexistente",
          category: "Procedimento avulso",
          amount_cents: 5000,
          due_date: "2026-11-22",
          treatment_plan_id: "plan-inexistente",
          mark_as_paid: false,
        },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      repo.createManualTransaction(
        { user: RECEPTIONIST },
        {
          kind: "receita",
          description: "Paciente divergente",
          category: "Procedimento avulso",
          amount_cents: 5000,
          due_date: "2026-11-22",
          patient_id: "outro-paciente",
          treatment_plan_id: "plan-1",
          mark_as_paid: false,
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const linked = await repo.createManualTransaction(
      { user: RECEPTIONIST },
      {
        kind: "receita",
        description: "Aditivo de plano válido",
        category: "Procedimento avulso",
        amount_cents: 5000,
        due_date: "2026-11-22",
        treatment_plan_id: "plan-1",
        treatment_item_id: "item-1",
        mark_as_paid: false,
      },
    );
    expect(linked.patient_id).toBe(PATIENT_A.id);
    expect(linked.treatment_item_id).toBe("item-1");
  });

  it("registra fechamento de caixa imutável exigindo justificativa em divergência e aplicando RBAC/tenant", async () => {
    const paidTodayPix: Transaction = {
      id: "tx-paid-pix",
      clinic_id: "clinic-a",
      created_by: "rec-1",
      kind: "receita",
      status: "pago",
      description: "Consulta PIX",
      category: "Consulta avulsa",
      amount_cents: toCents(20000),
      due_date: "2026-11-22",
      paid_at: "2026-11-22T15:00:00.000Z",
      payment_method: "pix",
      created_at: "2026-11-22T15:00:00.000Z",
      updated_at: "2026-11-22T15:00:00.000Z",
    };

    const { repo } = makeRepo([paidTodayPix, SEED_PENDING]);

    // Inicia vazio []
    expect(await repo.listCashClosings({ user: RECEPTIONIST })).toEqual([]);

    // Dentista bloqueado
    await expect(repo.listCashClosings({ user: DENTIST })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      repo.createCashClosing(
        { user: DENTIST },
        {
          closing_date: "2026-11-22",
          shift: "integral",
          counted_by_method_cents: { pix: 20000, cartao: 0, dinheiro: 0 },
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Divergência SEM justificativa -> ValidationError
    await expect(
      repo.createCashClosing(
        { user: RECEPTIONIST },
        {
          closing_date: "2026-11-22",
          shift: "manha",
          counted_by_method_cents: { pix: 19000, cartao: 0, dinheiro: 0 },
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Sem divergência -> dispensa justificativa
    const exactClosing = await repo.createCashClosing(
      { user: RECEPTIONIST },
      {
        closing_date: "2026-11-22",
        shift: "manha",
        counted_by_method_cents: { pix: 20000, cartao: 0, dinheiro: 0 },
      },
    );
    expect(exactClosing.expected_total_cents).toBe(20000);
    expect(exactClosing.counted_total_cents).toBe(20000);
    expect(exactClosing.discrepancy_cents).toBe(0);

    // Com divergência e justificativa válida -> aceita e registra sinal correto
    const discrepantClosing = await repo.createCashClosing(
      { user: GESTOR },
      {
        closing_date: "2026-11-22",
        shift: "tarde",
        counted_by_method_cents: { pix: 19500, cartao: 0, dinheiro: 0 },
        justification: "Diferença de R$ 5,00 em conferência bancária",
      },
    );
    expect(discrepantClosing.discrepancy_cents).toBe(-500);
    expect(discrepantClosing.justification).toBe("Diferença de R$ 5,00 em conferência bancária");

    expect(await repo.listCashClosings({ user: GESTOR })).toHaveLength(2);
    expect(await repo.listCashClosings({ user: OTHER_CLINIC_GESTOR })).toEqual([]);
  });

  it("aplica RBAC em comissões (dentista vê próprias, recepção bloqueada, gestor paga repasse) e audita descontos", async () => {
    const dentist1: User = { ...DENTIST, commission_rate_bps: 4000 };
    const dentist2: User = {
      ...DENTIST,
      id: "dent-2",
      auth_id: "auth-d2",
      full_name: "Dr. Lucas",
      email: "lucas@a.demo",
      cro: "CRO-PA 5388",
      commission_rate_bps: 3000,
    };

    const plan1: TreatmentPlan = {
      id: "plan-c1",
      clinic_id: "clinic-a",
      patient_id: PATIENT_A.id,
      dentist_id: dentist1.id,
      created_by: dentist1.id,
      status: "aprovado",
      subtotal_cents: toCents(100000),
      discount_cents: toCents(15000),
      discount_reason: "Desconto família",
      total_cents: toCents(85000),
      created_at: "2026-11-10T10:00:00.000Z",
      updated_at: "2026-11-10T10:00:00.000Z",
    };

    const plan2: TreatmentPlan = {
      id: "plan-c2",
      clinic_id: "clinic-a",
      patient_id: PATIENT_A.id,
      dentist_id: dentist2.id,
      created_by: dentist2.id,
      status: "aprovado",
      subtotal_cents: toCents(50000),
      discount_cents: toCents(0),
      total_cents: toCents(50000),
      created_at: "2026-11-11T10:00:00.000Z",
      updated_at: "2026-11-11T10:00:00.000Z",
    };

    const items: TreatmentItem[] = [
      {
        id: "it-1",
        clinic_id: "clinic-a",
        treatment_plan_id: plan1.id,
        procedure_code: "PROT-COR",
        procedure_name: "Coroa",
        faces: [],
        quantity: 1,
        unit_price_cents: toCents(100000),
        unit_cost_cents: toCents(20000),
        status: "planejado",
        created_at: "2026-11-10T10:00:00.000Z",
      },
    ];

    const paidPlan1: Transaction = {
      id: "tx-p1",
      clinic_id: "clinic-a",
      patient_id: PATIENT_A.id,
      treatment_plan_id: plan1.id,
      created_by: "rec-1",
      kind: "receita",
      status: "pago",
      description: "Parcela única Plano 1",
      category: "Tratamento odontológico",
      amount_cents: toCents(85000),
      due_date: "2026-11-22",
      paid_at: "2026-11-22T14:00:00.000Z",
      payment_method: "cartao", // MDR 3,5% = 2975
      created_at: "2026-11-10T10:00:00.000Z",
      updated_at: "2026-11-22T14:00:00.000Z",
    };

    const paidPlan2: Transaction = {
      id: "tx-p2",
      clinic_id: "clinic-a",
      patient_id: PATIENT_A.id,
      treatment_plan_id: plan2.id,
      created_by: "rec-1",
      kind: "receita",
      status: "pago",
      description: "Parcela única Plano 2",
      category: "Tratamento odontológico",
      amount_cents: toCents(50000),
      due_date: "2026-11-22",
      paid_at: "2026-11-22T14:30:00.000Z",
      payment_method: "pix", // MDR 0%
      created_at: "2026-11-11T10:00:00.000Z",
      updated_at: "2026-11-22T14:30:00.000Z",
    };

    const txStore = createDemoTransactionsStore([paidPlan1, paidPlan2]);
    const plansStore = createDemoPlansStore([plan1, plan2], items);
    const dirStore = createDemoDirectoryStore([GESTOR, RECEPTIONIST, dentist1, dentist2], []);
    const configStore = createDemoClinicConfigStore();

    const repo = createInMemoryFinanceRepository({
      transactionsStore: txStore,
      plansStore,
      directoryStore: dirStore,
      clinicConfigStore: configStore,
      nowProvider: () => new Date("2026-11-22T16:00:00.000Z"),
    });

    // Recepção bloqueada de ver comissões
    await expect(repo.getCommissionSummary({ user: RECEPTIONIST })).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    // Dentista vê APENAS a si mesmo (scope: "own")
    const ownSummary = await repo.getCommissionSummary({ user: dentist1 });
    expect(ownSummary.scope).toBe("own");
    expect(ownSummary.rows).toHaveLength(1);
    expect(ownSummary.rows[0]?.dentistId).toBe(dentist1.id);
    // 85000 - 2975 (MDR 3.5%) - 20000 (lab) = 62025 -> 40% = 24810
    expect(ownSummary.rows[0]?.commissionCents).toBe(24810);

    // Gestor vê TODOS os dentistas (scope: "all")
    const gestorSummary = await repo.getCommissionSummary({ user: GESTOR });
    expect(gestorSummary.scope).toBe("all");
    expect(gestorSummary.rows).toHaveLength(2);
    expect(gestorSummary.totalCommissionCents).toBe(24810 + 15000);

    // Apenas Gestor pode pagar repasse
    await expect(
      repo.payoutCommission(
        { user: dentist1 },
        {
          dentist_id: dentist1.id,
          amount_cents: 24810,
          payment_method: "pix",
          reference_date: "2026-11-22",
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      repo.payoutCommission(
        { user: RECEPTIONIST },
        {
          dentist_id: dentist1.id,
          amount_cents: 24810,
          payment_method: "pix",
          reference_date: "2026-11-22",
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const payoutTx = await repo.payoutCommission(
      { user: GESTOR },
      {
        dentist_id: dentist1.id,
        amount_cents: 24810,
        payment_method: "pix",
        reference_date: "2026-11-22",
        notes: "Nov/2026",
      },
    );
    expect(payoutTx.kind).toBe("despesa");
    expect(payoutTx.status).toBe("pago");
    expect(payoutTx.category).toBe("Folha / Repasse");
    expect(payoutTx.amount_cents).toBe(24810);
    expect(txStore.findById("clinic-a", payoutTx.id)).not.toBeNull();

    // Auditoria de descontos retorna apenas planos com discount_cents > 0 da clínica
    const auditPlans = await repo.listDiscountAuditPlans({ user: GESTOR });
    expect(auditPlans.map((p) => p.id)).toEqual([plan1.id]);
    expect(await repo.listDiscountAuditPlans({ user: OTHER_CLINIC_GESTOR })).toEqual([]);
  });
});
