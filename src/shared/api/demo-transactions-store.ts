import type { ID, Transaction } from "@/shared/types/domain";
import {
  ConflictError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";

export const DEMO_LEDGER_STORAGE_MODE = REPOSITORY_MODE;

function cloneTransaction(tx: Transaction): Transaction {
  return { ...tx };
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

export const sharedDemoTransactionsStore = new InMemoryDemoTransactionsStore([]);
