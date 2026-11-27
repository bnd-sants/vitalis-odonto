import type { ID, Transaction } from "@/shared/types/domain";
import {
  ConflictError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";
import { addMonthsToLocalDate, getTodayLocalDate } from "@/shared/lib/date";
import { toCents } from "@/shared/lib/money";

export const DEMO_LEDGER_STORAGE_MODE = REPOSITORY_MODE;

const DEMO_CLINIC_ID = "11111111-1111-4111-8111-111111111111";
const DEMO_USER_LUCAS_ID = "22222222-2222-4222-8222-222222222202";
const DEMO_USER_ANA_ID = "22222222-2222-4222-8222-222222222203";
const DEMO_PATIENT_MARIANA_ID = "33333333-3333-4333-8333-333333333301";
const DEMO_PATIENT_PEDRO_ID = "33333333-3333-4333-8333-333333333302";
const DEMO_PLAN_PEDRO_ID = "99999999-9999-4999-8999-999999999902";

function cloneTransaction(tx: Transaction): Transaction {
  return { ...tx };
}

function createFictitiousDemoTransactionsSeed(): Transaction[] {
  const today = getTodayLocalDate();
  const nextMonth = addMonthsToLocalDate(today, 1);
  // 15:00Z guarantees the exact same calendar date in America/Sao_Paulo (12:00 BRT).
  const todayRealizedIso = `${today}T15:00:00.000Z`;

  return [
    {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01",
      clinic_id: DEMO_CLINIC_ID,
      patient_id: DEMO_PATIENT_PEDRO_ID,
      treatment_plan_id: DEMO_PLAN_PEDRO_ID,
      created_by: DEMO_USER_LUCAS_ID,
      kind: "receita",
      status: "pendente",
      description: "Parcela 1/1 — Plano de tratamento",
      category: "Tratamento odontológico",
      amount_cents: toCents(12000),
      due_date: nextMonth,
      installment_no: 1,
      installment_count: 1,
      created_at: "2026-02-10T16:30:00.000Z",
      updated_at: "2026-02-10T16:30:00.000Z",
    },
    {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02",
      clinic_id: DEMO_CLINIC_ID,
      patient_id: DEMO_PATIENT_MARIANA_ID,
      created_by: DEMO_USER_ANA_ID,
      kind: "receita",
      status: "pago",
      description: "Avaliação odontológica e profilaxia (avulsa)",
      category: "Consulta avulsa",
      amount_cents: toCents(15000),
      due_date: today,
      paid_at: todayRealizedIso,
      payment_method: "pix",
      created_at: todayRealizedIso,
      updated_at: todayRealizedIso,
    },
    {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03",
      clinic_id: DEMO_CLINIC_ID,
      created_by: DEMO_USER_ANA_ID,
      kind: "despesa",
      status: "pago",
      description: "Reposição de luvas e anestésicos",
      category: "Materiais e insumos",
      amount_cents: toCents(4500),
      due_date: today,
      paid_at: todayRealizedIso,
      payment_method: "cartao",
      created_at: todayRealizedIso,
      updated_at: todayRealizedIso,
    },
  ];
}

/**
 * Shared append/update DEMO-only in-memory ledger connecting treatment plan installments
 * and the clinic finance module without hard deletes.
 * In production, replace with PostgreSQL + RLS + transactional RPCs.
 */
export class InMemoryDemoTransactionsStore {
  private records: Transaction[];

  constructor(initial: readonly Transaction[] = []) {
    this.records = initial.map(cloneTransaction);
  }

  listByClinic(clinicId: ID): Transaction[] {
    return this.records.filter((tx) => tx.clinic_id === clinicId).map(cloneTransaction);
  }

  listByPlan(clinicId: ID, planId: ID): Transaction[] {
    return this.records
      .filter((tx) => tx.clinic_id === clinicId && tx.treatment_plan_id === planId)
      .sort((a, b) => (a.installment_no ?? 0) - (b.installment_no ?? 0))
      .map(cloneTransaction);
  }

  findById(clinicId: ID, id: ID): Transaction | null {
    const found = this.records.find((tx) => tx.clinic_id === clinicId && tx.id === id);
    return found ? cloneTransaction(found) : null;
  }

  /**
   * Append a batch atomically inside a clinic scope, enforcing UNIQUE(treatment_plan_id, installment_no)
   * when installments are tied to a treatment plan.
   */
  appendAtomic(clinicId: ID, items: readonly Transaction[]): Transaction[] {
    const staged = items.map(cloneTransaction);
    const seenPlanInstallments = new Set(
      this.records
        .filter((tx) => tx.clinic_id === clinicId && tx.treatment_plan_id && tx.installment_no)
        .map((tx) => `${tx.treatment_plan_id}:${tx.installment_no}`),
    );

    for (const tx of staged) {
      if (tx.clinic_id !== clinicId) {
        throw new ValidationError("Transação pertence a outra clínica.");
      }
      if (tx.treatment_plan_id && tx.installment_no !== undefined) {
        const key = `${tx.treatment_plan_id}:${tx.installment_no}`;
        if (seenPlanInstallments.has(key)) {
          throw new ConflictError(
            `Parcela ${tx.installment_no} já registrada para este plano de tratamento.`,
          );
        }
        seenPlanInstallments.add(key);
      }
    }

    for (const tx of staged) {
      this.records.push(tx);
    }
    return staged.map(cloneTransaction);
  }

  updateById(clinicId: ID, id: ID, updater: (current: Transaction) => Transaction): Transaction {
    const index = this.records.findIndex((tx) => tx.clinic_id === clinicId && tx.id === id);
    if (index === -1) {
      throw new NotFoundError("Transação financeira não encontrada nesta clínica.");
    }

    const updated = cloneTransaction(updater(cloneTransaction(this.records[index])));
    if (updated.clinic_id !== clinicId || updated.id !== id) {
      throw new ValidationError("Violação de integridade ao atualizar transação.");
    }

    this.records[index] = updated;
    return cloneTransaction(updated);
  }
}

export function createDemoTransactionsStore(
  initial: readonly Transaction[] = [],
): InMemoryDemoTransactionsStore {
  return new InMemoryDemoTransactionsStore(initial);
}

export const sharedDemoTransactionsStore = new InMemoryDemoTransactionsStore(
  createFictitiousDemoTransactionsSeed(),
);
