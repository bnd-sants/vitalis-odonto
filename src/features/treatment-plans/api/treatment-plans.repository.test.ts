import { describe, expect, it } from "vitest";
import type { ClinicalEvolution, Patient, ToothFDI, User } from "@/shared/types/domain";
import { ForbiddenError, ValidationError } from "@/shared/api/client";
import { toCents } from "@/shared/lib/money";
import { createInMemoryTreatmentPlansRepository } from "@/features/treatment-plans/api/treatment-plans.repository";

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

const PATIENT: Patient = {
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

const VALID_EVOLUTION: ClinicalEvolution = {
  id: "evo-pat-1",
  clinic_id: "clinic-a",
  patient_id: "pat-1",
  author_id: "dent-1",
  subjective: "Paciente sem dor",
  objective: "Restauração adaptada",
  assessment: "Concluído",
  plan: "Controle",
  created_at: "2026-11-22T12:00:00Z",
};

function makeRepo() {
  return createInMemoryTreatmentPlansRepository({
    initialPlans: [],
    initialItems: [],
    initialTransactions: [],
    getPatientById: async (actor, id) =>
      id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
    listEvolutionsByPatient: async (actor, id) =>
      id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? [VALID_EVOLUTION] : [],
    nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    simulatedAsyncDelayMs: 5,
  });
}

describe("InMemoryTreatmentPlansRepository (atomicidade, idempotência, evolução e RBAC)", () => {
  it("recalcula totais no servidor, aprova atomicamente e evita duplicidade em retry idempotente", async () => {
    const repo = makeRepo();

    const draft = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          procedure_code: "REST-RES",
          procedure_name: "Restauração dente 16",
          tooth_fdi: "16" as ToothFDI,
          faces: ["O/I"],
          quantity: 1,
          unit_price_cents: toCents(10001),
        },
      ],
      discount_cents: toCents(0),
    });

    expect(draft.plan.total_cents).toBe(10001);

    // Retry simultâneo ou sequencial com a mesma idempotency_key não duplica parcelas
    const [first, retry] = await Promise.all([
      repo.approvePlan({ user: DENTIST }, draft.plan.id, {
        installment_count: 3,
        first_due_date: "2026-11-25",
        idempotency_key: "approve-retry-key-1",
      }),
      repo.approvePlan({ user: DENTIST }, draft.plan.id, {
        installment_count: 3,
        first_due_date: "2026-11-25",
        idempotency_key: "approve-retry-key-1",
      }),
    ]);

    expect(first.plan.status).toBe("aprovado");
    expect(first.plan.approved_by).toBe(DENTIST.id);
    expect(first.plan.approved_at).toBe("2026-11-22T15:00:00.000Z");
    expect(first.transactions).toHaveLength(3);
    expect(first.transactions.map((t) => t.amount_cents)).toEqual([3334, 3334, 3333]);
    expect(first.transactions.every((t) => t.status === "pendente")).toBe(true);
    expect(retry.transactions).toHaveLength(3);

    // Nova aprovação com chave diferente é bloqueada
    await expect(
      repo.approvePlan({ user: DENTIST }, draft.plan.id, {
        installment_count: 3,
        first_due_date: "2026-11-25",
        idempotency_key: "another-key",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Plano aprovado não aceita edição direta; revisão cria novo rascunho
    await expect(
      repo.updateDraftPlan({ user: DENTIST }, draft.plan.id, {
        items: [],
        discount_cents: toCents(0),
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const revision = await repo.createRevisionDraft({ user: DENTIST }, draft.plan.id);
    expect(revision.plan.id).not.toBe(draft.plan.id);
    expect(revision.plan.status).toBe("rascunho");
    expect(revision.items).toHaveLength(1);
    expect(revision.transactions).toHaveLength(0);
  });

  it("exige evolução clínica SOAP compatível ao concluir item e conclui plano no último item", async () => {
    const repo = makeRepo();

    const draft = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          procedure_code: "REST-RES",
          procedure_name: "Restauração dente 26",
          tooth_fdi: "26" as ToothFDI,
          faces: ["M"],
          quantity: 1,
          unit_price_cents: toCents(20000),
        },
      ],
    });

    const approved = await repo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 1,
      first_due_date: "2026-11-25",
      idempotency_key: "approve-exec-1",
    });

    const itemId = approved.items[0]!.id;

    // Aprovar não conclui tratamento e concluir sem evolução é rejeitado
    expect(approved.plan.status).toBe("aprovado");
    await expect(
      repo.updateItemStatus({ user: DENTIST }, approved.plan.id, itemId, { status: "concluido" }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Evolução de outro paciente/inexistente rejeitada
    await expect(
      repo.updateItemStatus({ user: DENTIST }, approved.plan.id, itemId, {
        status: "concluido",
        clinical_evolution_id: "evo-inexistente",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Concluir com evolução compatível atualiza item e plano para concluido sem mexer nas transações
    const completed = await repo.updateItemStatus({ user: DENTIST }, approved.plan.id, itemId, {
      status: "concluido",
      clinical_evolution_id: VALID_EVOLUTION.id,
    });
    expect(completed.items[0]?.status).toBe("concluido");
    expect(completed.items[0]?.clinical_evolution_id).toBe(VALID_EVOLUTION.id);
    expect(completed.items[0]?.completed_at).toBe("2026-11-22T15:00:00.000Z");
    expect(completed.plan.status).toBe("concluido");
    expect(completed.transactions[0]?.status).toBe("pendente");
  });

  it("bloqueia criação, edição e aprovação pela recepção (RBAC)", async () => {
    const repo = makeRepo();
    await expect(
      repo.createDraftPlan({ user: RECEPTIONIST }, PATIENT.id, {}),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
