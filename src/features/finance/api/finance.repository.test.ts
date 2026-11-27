import { describe, expect, it } from "vitest";
import type { Patient, Transaction, User } from "@/shared/types/domain";
import {
  ForbiddenError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";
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
});
