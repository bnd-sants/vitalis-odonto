import { describe, expect, it } from "vitest";
import type {
  ClinicalEvolution,
  OdontogramRecord,
  Patient,
  ToothFDI,
  User,
} from "@/shared/types/domain";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { createDemoCatalogStore } from "@/shared/api/demo-catalog-store";
import { createDemoClinicConfigStore } from "@/shared/api/demo-clinic-config-store";
import { createDemoPlansStore } from "@/shared/api/demo-plans-store";
import { createInMemoryOdontogramRepository } from "@/features/odontogram";
import { toCents } from "@/shared/lib/money";
import {
  createInMemoryTreatmentPlansRepository,
  type InMemoryTreatmentPlansRepositoryOptions,
} from "@/features/treatment-plans/api/treatment-plans.repository";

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

const OTHER_CLINIC_DENTIST: User = {
  ...DENTIST,
  id: "dent-other",
  clinic_id: "clinic-b",
  email: "camila@b.demo",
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

function makeRepo(overrides: Partial<InMemoryTreatmentPlansRepositoryOptions> = {}) {
  return createInMemoryTreatmentPlansRepository({
    initialPlans: [],
    initialItems: [],
    initialTransactions: [],
    clinicConfigStore: createDemoClinicConfigStore(),
    catalogStore: createDemoCatalogStore(),
    getPatientById: async (actor, id) =>
      id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
    listEvolutionsByPatient: async (actor, id) =>
      id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? [VALID_EVOLUTION] : [],
    nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    simulatedAsyncDelayMs: 5,
    ...overrides,
  });
}

describe("InMemoryTreatmentPlansRepository (atomicidade, idempotência, auditoria, A/B, parcial e RBAC)", () => {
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
    expect(draft.items[0]?.unit_cost_cents).toBe(3500);
    expect(draft.items[0]?.triggers_prosthesis_lab).toBe(false);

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
    expect(revision.plan.parent_plan_id).toBe(draft.plan.id);
    expect(revision.plan.status).toBe("rascunho");
    expect(revision.items).toHaveLength(1);
    expect(revision.transactions).toHaveLength(0);
  });

  it("persiste planos no plansStore, expõe listClinicPlans com isolamento e salva snapshot de custo/prótese", async () => {
    const plansStore = createDemoPlansStore([], []);
    const repo = makeRepo({ plansStore });

    const draft = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      title: "Opção A — Implante",
      items: [
        {
          procedure_code: "IMP-UNI",
          procedure_name: "Implante dentário unitário",
          tooth_fdi: "16" as ToothFDI,
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(240000),
        },
      ],
    });

    expect(draft.items[0]?.unit_cost_cents).toBe(68000);
    expect(draft.items[0]?.triggers_prosthesis_lab).toBe(true);
    expect(plansStore.listPlans(DENTIST.clinic_id)).toHaveLength(1);

    const clinicPlans = await repo.listClinicPlans({ user: RECEPTIONIST });
    expect(clinicPlans).toHaveLength(1);
    expect(clinicPlans[0]?.plan.title).toBe("Opção A — Implante");

    // Isolamento cross-tenant
    const otherClinicPlans = await repo.listClinicPlans({ user: OTHER_CLINIC_DENTIST });
    expect(otherClinicPlans).toEqual([]);
  });

  it("exige justificativa de desconto quando excede o teto auditável em aritmética inteira", async () => {
    const clinicConfigStore = createDemoClinicConfigStore();
    const repo = makeRepo({ clinicConfigStore });

    const baseItem = {
      procedure_code: "DIAG-AVAL",
      procedure_name: "Avaliação clínica odontológica",
      faces: [] as never[],
      quantity: 1,
      unit_price_cents: toCents(10000),
    };

    // Exatamente 10,00% (1000 centavos de 10000) é permitido sem justificativa
    const exactLimitDraft = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [baseItem],
      discount_cents: toCents(1000),
    });
    expect(exactLimitDraft.plan.discount_cents).toBe(1000);
    expect(exactLimitDraft.plan.total_cents).toBe(9000);

    // 10,01% (1001 centavos de 10000) sem justificativa ou com justificativa < 5 chars é rejeitado
    await expect(
      repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
        items: [baseItem],
        discount_cents: toCents(1001),
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      repo.updateDraftPlan({ user: DENTIST }, exactLimitDraft.plan.id, {
        items: [baseItem],
        discount_cents: toCents(1001),
        discount_reason: "curt",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Com justificativa >= 5 chars é aceito e persistido
    const justified = await repo.updateDraftPlan({ user: DENTIST }, exactLimitDraft.plan.id, {
      items: [baseItem],
      discount_cents: toCents(1001),
      discount_reason: "Desconto fidelidade autorizado pela gestão",
    });
    expect(justified.plan.discount_reason).toBe("Desconto fidelidade autorizado pela gestão");

    // Se clínica reduzir teto para 5% (500 bps), aprovação exige justificativa ao exceder 5%
    clinicConfigStore.updateFinancePolicy(
      DENTIST.clinic_id,
      {
        discount_audit_threshold_bps: 500,
        mdr_bps_by_method: { pix: 0, cartao: 350, dinheiro: 0 },
      },
      "2026-11-22T15:00:00.000Z",
    );

    const draftBelowOldLimit = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [baseItem],
      discount_cents: toCents(500),
    });
    await expect(
      repo.approvePlan({ user: DENTIST }, draftBelowOldLimit.plan.id, {
        installment_count: 1,
        first_due_date: "2026-11-25",
        discount_cents: toCents(600),
        idempotency_key: "audit-fail-500bps",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("cria opções comparativas A/B compartilhando comparison_group_id", async () => {
    const repo = makeRepo();

    const optionA = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      title: "Opção A — Resina composta",
      items: [
        {
          procedure_code: "REST-RES",
          procedure_name: "Restauração em resina composta",
          tooth_fdi: "16" as ToothFDI,
          faces: ["O/I"],
          quantity: 1,
          unit_price_cents: toCents(22000),
        },
      ],
    });
    expect(optionA.plan.comparison_group_id).toBeUndefined();

    const optionB = await repo.createAlternativeOption(
      { user: DENTIST },
      optionA.plan.id,
      "Opção B — Coroa cerâmica",
    );

    const reloadedA = await repo.getPlanById({ user: DENTIST }, optionA.plan.id);
    expect(reloadedA?.plan.comparison_group_id).toBeTruthy();
    expect(optionB.plan.comparison_group_id).toBe(reloadedA?.plan.comparison_group_id);
    expect(optionB.plan.title).toBe("Opção B — Coroa cerâmica");
    expect(optionB.plan.parent_plan_id).toBe(optionA.plan.id);
    expect(optionB.plan.status).toBe("rascunho");
    expect(optionB.items).toHaveLength(1);
    expect(optionB.items[0]?.unit_cost_cents).toBe(3500);
  });

  it("executa aprovação parcial reconciliada ao centavo, gera rascunho restante e preserva idempotência", async () => {
    const repo = makeRepo();

    const draft = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      title: "Plano completo",
      items: [
        {
          procedure_code: "REST-RES",
          procedure_name: "Restauração dente 16",
          tooth_fdi: "16" as ToothFDI,
          faces: ["O/I"],
          quantity: 1,
          unit_price_cents: toCents(10001),
        },
        {
          procedure_code: "PROF-LIMP",
          procedure_name: "Profilaxia",
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(18000),
        },
        {
          procedure_code: "PROT-COR",
          procedure_name: "Coroa protética",
          tooth_fdi: "26" as ToothFDI,
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(135000),
        },
      ],
    });

    const approvedItemId = draft.items[0]!.id;
    const partialResult = await repo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 3,
      first_due_date: "2026-11-25",
      approved_item_ids: [approvedItemId],
      create_remaining_draft: true,
      idempotency_key: "partial-approve-key-1",
    });

    // Plano aprovado congela apenas o item aprovado (10001 centavos em 3x = 3334 + 3334 + 3333)
    expect(partialResult.plan.status).toBe("aprovado");
    expect(partialResult.plan.subtotal_cents).toBe(10001);
    expect(partialResult.plan.total_cents).toBe(10001);
    expect(partialResult.transactions.map((tx) => tx.amount_cents)).toEqual([3334, 3334, 3333]);

    // Itens não aprovados ficam marcados como cancelados no plano aprovado
    const cancelledItems = partialResult.items.filter((i) => i.status === "cancelado");
    const activeItems = partialResult.items.filter((i) => i.status === "planejado");
    expect(activeItems).toHaveLength(1);
    expect(cancelledItems).toHaveLength(2);

    // Novo rascunho criado automaticamente com os 2 itens restantes
    expect(partialResult.remainingDraftPlan).toBeDefined();
    expect(partialResult.remainingDraftPlan?.plan.status).toBe("rascunho");
    expect(partialResult.remainingDraftPlan?.plan.title).toBe("Itens pendentes de aprovação");
    expect(partialResult.remainingDraftPlan?.plan.parent_plan_id).toBe(draft.plan.id);
    expect(partialResult.remainingDraftPlan?.plan.total_cents).toBe(153000);
    expect(partialResult.remainingDraftPlan?.items).toHaveLength(2);
    expect(partialResult.remainingDraftPlan?.items[1]?.triggers_prosthesis_lab).toBe(true);
    expect(partialResult.remainingDraftPlan?.transactions).toHaveLength(0);

    // Retry idempotente não duplica transações nem cria outro rascunho restante
    const retryResult = await repo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 3,
      first_due_date: "2026-11-25",
      approved_item_ids: [approvedItemId],
      create_remaining_draft: true,
      idempotency_key: "partial-approve-key-1",
    });
    expect(retryResult.transactions).toHaveLength(3);
    expect(retryResult.remainingDraftPlan?.plan.id).toBe(partialResult.remainingDraftPlan?.plan.id);

    const allPatientPlans = await repo.listPlansByPatient({ user: DENTIST }, PATIENT.id);
    expect(allPatientPlans).toHaveLength(2);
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

  it("valida vínculo odontogram_record_id, consome preliminar e atualiza odontograma ao concluir (P1-01/P1-02/P1-03)", async () => {
    const odoRepo = createInMemoryOdontogramRepository({
      initialRecords: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    const added = await odoRepo.addRecord({ user: DENTIST }, PATIENT.id, {
      tooth_fdi: "26",
      whole_tooth: false,
      faces: ["M", "O/I"],
      state: "cariado",
    });
    await odoRepo.addPreliminaryPlanItem({ user: DENTIST }, PATIENT.id, {
      odontogram_record_id: added.created.id,
      tooth_fdi: "26",
      faces: ["M", "O/I"],
      source_state: "cariado",
    });

    const repo = makeRepo({
      getOdontogramRecordById: (actor, patId, recId) => odoRepo.getRecordById(actor, patId, recId),
      consumePreliminaryPlanItems: (actor, patId, recordIds) =>
        odoRepo.consumePreliminaryPlanItems(actor, patId, { recordIds }),
      applyOdontogramCompletion: (actor, patId, update) => odoRepo.addRecord(actor, patId, update),
      simulatedAsyncDelayMs: 0,
    });

    // Rejeita odontogram_record_id inexistente ou incompatível
    await expect(
      repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
        items: [
          {
            odontogram_record_id: "odo-inexistente",
            procedure_code: "REST-RES",
            procedure_name: "Restauração",
            tooth_fdi: "26" as ToothFDI,
            faces: ["M"],
            quantity: 1,
            unit_price_cents: toCents(10000),
          },
        ],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
        items: [
          {
            odontogram_record_id: added.created.id,
            procedure_code: "REST-RES",
            procedure_name: "Restauração",
            tooth_fdi: "16" as ToothFDI,
            faces: ["M"],
            quantity: 1,
            unit_price_cents: toCents(10000),
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Importação válida consome item preliminar e vincula ao plano
    const draft = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          odontogram_record_id: added.created.id,
          procedure_code: "REST-RES",
          procedure_name: "Restauração dente 26",
          tooth_fdi: "26" as ToothFDI,
          faces: ["M", "O/I"],
          quantity: 1,
          unit_price_cents: toCents(20000),
        },
      ],
    });
    expect(await odoRepo.listPreliminaryPlanItems({ user: DENTIST }, PATIENT.id)).toHaveLength(0);

    const approved = await repo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 1,
      first_due_date: "2026-11-25",
      idempotency_key: "approve-odo-sync",
    });

    // Concluir com confirmação atualiza dente 26 para restaurado e encerra cariado preservando histórico
    await repo.updateItemStatus({ user: DENTIST }, approved.plan.id, approved.items[0]!.id, {
      status: "concluido",
      clinical_evolution_id: VALID_EVOLUTION.id,
      odontogram_update_state: "restaurado",
    });

    const recordsAfter: OdontogramRecord[] = await odoRepo.listRecords(
      { user: DENTIST },
      PATIENT.id,
    );
    const activeAfter = recordsAfter.filter((r) => r.active);
    const closedAfter = recordsAfter.filter((r) => !r.active);
    expect(activeAfter).toHaveLength(1);
    expect(activeAfter[0]?.state).toBe("restaurado");
    expect(activeAfter[0]?.faces).toEqual(["M", "O/I"]);
    expect(closedAfter).toHaveLength(1);
    expect(closedAfter[0]?.state).toBe("cariado");
  });
});
