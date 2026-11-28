import { describe, expect, it } from "vitest";
import type { ToothFDI, User } from "@/shared/types/domain";
import { ForbiddenError } from "@/shared/api/client";
import { createDemoTransactionsStore } from "@/shared/api/demo-transactions-store";
import { toCents } from "@/shared/lib/money";
import { createInMemoryPatientsRepository } from "@/features/patients";
import {
  createInMemoryScheduleRepository,
  buildWhatsAppConfirmationUrl,
} from "@/features/schedule";
import {
  createInMemoryAnamnesisRepository,
  createInMemoryEvolutionsRepository,
  deriveClinicalAlerts,
} from "@/features/clinical";
import { createInMemoryOdontogramRepository } from "@/features/odontogram";
import {
  buildInstallments,
  createInMemoryTreatmentPlansRepository,
} from "@/features/treatment-plans";
import {
  computeCashflowSummary,
  createInMemoryFinanceRepository,
  reconcilePlanFinancials,
  selectReceivables,
} from "@/features/finance";

const CLINIC_ID = "clinic-mvp-e2e";

const DENTIST: User = {
  id: "u-dent",
  clinic_id: CLINIC_ID,
  auth_id: "auth-dent",
  full_name: "Dra. Camila Rocha",
  email: "camila@mvp.demo",
  roles: ["dentista"],
  cro: "CRO-PA 4120",
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const RECEPTIONIST: User = {
  id: "u-rec",
  clinic_id: CLINIC_ID,
  auth_id: "auth-rec",
  full_name: "Ana Costa",
  email: "ana@mvp.demo",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const GESTOR: User = {
  id: "u-gest",
  clinic_id: CLINIC_ID,
  auth_id: "auth-gest",
  full_name: "Marcos Lima",
  email: "marcos@mvp.demo",
  roles: ["gestor"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const OTHER_CLINIC_GESTOR: User = {
  ...GESTOR,
  id: "u-other",
  clinic_id: "clinic-other",
};

describe("MVP Vitalis Odonto — fluxo integrado ponta a ponta", () => {
  it("executa agenda → clínica (anamnese/SOAP/odontograma) → plano/orçamento → parcelas → recebimento → conclusão", async () => {
    const fixedNow = new Date("2026-11-22T15:00:00.000Z");
    const clinicChairs = [
      {
        id: "chair-mvp-1",
        clinic_id: CLINIC_ID,
        name: "Cadeira 01",
        active: true,
        created_at: "2026-01-10T12:00:00.000Z",
        updated_at: "2026-01-10T12:00:00.000Z",
      },
    ];

    const transactionsStore = createDemoTransactionsStore([]);
    const patientsRepo = createInMemoryPatientsRepository([]);

    const scheduleRepo = createInMemoryScheduleRepository({
      initialAppointments: [],
      chairs: clinicChairs,
      users: [DENTIST],
      getPatientById: async (actor, id) =>
        patientsRepo.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          id,
        ),
      nowProvider: () => fixedNow,
    });

    const anamnesisRepo = createInMemoryAnamnesisRepository({
      initialAnamneses: [],
      getPatientById: async (actor, id) =>
        patientsRepo.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          id,
        ),
      nowProvider: () => fixedNow,
    });

    const evolutionsRepo = createInMemoryEvolutionsRepository({
      initialEvolutions: [],
      getPatientById: async (actor, id) =>
        patientsRepo.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          id,
        ),
      getAppointmentById: async (actor, id) => {
        const list = await scheduleRepo.listAppointments({ user: actor.user });
        return list.find((a) => a.id === id) ?? null;
      },
      nowProvider: () => fixedNow,
    });

    const odontogramRepo = createInMemoryOdontogramRepository({
      initialRecords: [],
      getPatientById: async (actor, id) =>
        patientsRepo.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          id,
        ),
      nowProvider: () => fixedNow,
    });

    const plansRepo = createInMemoryTreatmentPlansRepository({
      initialPlans: [],
      initialItems: [],
      transactionsStore,
      getPatientById: async (actor, id) =>
        patientsRepo.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          id,
        ),
      listEvolutionsByPatient: async (actor, id) =>
        evolutionsRepo.listByPatient({ user: actor.user }, id),
      getOdontogramRecordById: (actor, patId, recId) =>
        odontogramRepo.getRecordById(actor, patId, recId),
      consumePreliminaryPlanItems: (actor, patId, recordIds) =>
        odontogramRepo.consumePreliminaryPlanItems(actor, patId, { recordIds }),
      applyOdontogramCompletion: (actor, patId, update) =>
        odontogramRepo.addRecord(actor, patId, update),
      nowProvider: () => fixedNow,
    });

    const financeRepo = createInMemoryFinanceRepository({
      transactionsStore,
      getPatientById: async (actor, id) =>
        patientsRepo.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          id,
        ),
      nowProvider: () => fixedNow,
    });

    // 1. Recepção cadastra paciente menor com responsável e agenda consulta
    const patient = await patientsRepo.create(
      {
        userId: RECEPTIONIST.id,
        clinicId: CLINIC_ID,
        roles: RECEPTIONIST.roles,
        active: RECEPTIONIST.active,
      },
      {
        full_name: "Pedro Henrique Matos",
        birth_date: "2016-09-23",
        phone_e164: "+5591900000002",
        guardian: {
          full_name: "Fernanda Matos",
          relationship: "Mãe",
          phone_e164: "+5591900000003",
        },
        active: true,
      },
    );

    const appointment = await scheduleRepo.createAppointment(
      { user: RECEPTIONIST },
      {
        patient_id: patient.id,
        dentist_id: DENTIST.id,
        chair_id: clinicChairs[0].id,
        starts_at: "2026-11-22T14:00:00.000Z",
        ends_at: "2026-11-22T14:45:00.000Z",
        reason: "Avaliação dor dente 26",
      },
    );

    const wa = buildWhatsAppConfirmationUrl({
      patient,
      clinicName: "Vitalis Odonto",
      dentistName: DENTIST.full_name,
      startsAt: appointment.starts_at,
    });
    expect(wa.url).toContain("wa.me/5591900000003");

    await scheduleRepo.transitionStatus({ user: RECEPTIONIST }, appointment.id, "confirmado");
    await scheduleRepo.recordArrival({ user: RECEPTIONIST }, appointment.id);

    // Recepção não edita conteúdo clínico
    await expect(
      anamnesisRepo.createVersion({ user: RECEPTIONIST }, patient.id, {
        chief_complaint: "Tentativa indevida",
        allergies: [],
        medications: [],
        hypertension: "nao",
        diabetes: "nao",
        uses_anticoagulants: "nao",
        pregnancy: "nao_se_aplica",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 2. Dentista inicia atendimento, registra anamnese (alerta), evolução SOAP e odontograma
    await scheduleRepo.transitionStatus({ user: DENTIST }, appointment.id, "em_atendimento");

    const anamnesis = await anamnesisRepo.createVersion({ user: DENTIST }, patient.id, {
      chief_complaint: "Dor provocada no dente 26 ao mastigar.",
      allergies: [{ substance: "Dipirona", reaction: "Edema", active: true }],
      medications: [],
      hypertension: "nao",
      diabetes: "nao",
      uses_anticoagulants: "desconhecido",
      pregnancy: "nao_se_aplica",
    });
    const alerts = deriveClinicalAlerts(anamnesis);
    expect(alerts.criticalAlerts.some((a) => a.category === "allergy")).toBe(true);
    expect(alerts.hasPendingCompletion).toBe(true);

    const evolution = await evolutionsRepo.createEvolution({ user: DENTIST }, patient.id, {
      appointment_id: appointment.id,
      subjective: "Dor ao frio em molar superior esquerdo.",
      objective: "Cavidade mesio-oclusal no 26.",
      assessment: "Cárie dentinária sem comprometimento pulpar.",
      plan: "Restauração em resina composta e profilaxia.",
    });

    const addedOdo = await odontogramRepo.addRecord({ user: DENTIST }, patient.id, {
      tooth_fdi: "26",
      whole_tooth: false,
      faces: ["M", "O/I"],
      state: "cariado",
    });
    const prelim = await odontogramRepo.addPreliminaryPlanItem({ user: DENTIST }, patient.id, {
      odontogram_record_id: addedOdo.created.id,
      tooth_fdi: "26",
      faces: ["M", "O/I"],
      source_state: "cariado",
    });

    // 3. Dentista monta orçamento com item do odontograma + profilaxia, aplica desconto e aprova em 3x
    const draft = await plansRepo.createDraftPlan({ user: DENTIST }, patient.id, {
      items: [
        {
          odontogram_record_id: prelim.odontogram_record_id,
          procedure_code: "REST-RES",
          procedure_name: prelim.procedure_label,
          tooth_fdi: "26" as ToothFDI,
          faces: [...prelim.faces],
          quantity: 1,
          unit_price_cents: toCents(10001),
        },
        {
          procedure_code: "PROF-LIMP",
          procedure_name: "Profilaxia",
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(5000),
        },
      ],
      discount_cents: toCents(5000),
      discount_reason: "Desconto comercial aprovado pela gestão",
    });
    expect(draft.plan.total_cents).toBe(10001);
    expect(
      await odontogramRepo.listPreliminaryPlanItems({ user: DENTIST }, patient.id),
    ).toHaveLength(0);

    const expectedPreview = buildInstallments({
      total_cents: toCents(10001),
      installment_count: 3,
      first_due_date: "2026-11-25",
    });
    expect(expectedPreview.map((p) => p.amount_cents)).toEqual([3334, 3334, 3333]);

    const approved = await plansRepo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 3,
      first_due_date: "2026-11-25",
      idempotency_key: "e2e-approve-key-1",
    });
    expect(approved.plan.status).toBe("aprovado");
    expect(approved.transactions).toHaveLength(3);

    // Antes da baixa: pendentes = 10001 centavos, caixa realizado = 0
    const beforePayTxs = await financeRepo.listTransactions({ user: RECEPTIONIST });
    expect(selectReceivables(beforePayTxs, { today: "2026-11-22" })).toHaveLength(3);
    expect(computeCashflowSummary(beforePayTxs).totalIncomeCents).toBe(0);

    // Dentista sem papel financeiro não pode dar baixa
    await expect(
      financeRepo.settleTransaction({ user: DENTIST }, approved.transactions[0]!.id, {
        payment_method: "pix",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 4. Recepção dá baixa integral nas parcelas 1 e 2; pagamento não conclui plano clínico
    await financeRepo.settleTransaction({ user: RECEPTIONIST }, approved.transactions[0]!.id, {
      payment_method: "pix",
    });
    await financeRepo.settleTransaction({ user: RECEPTIONIST }, approved.transactions[1]!.id, {
      payment_method: "cartao",
    });

    const planAfterPartialPayments = await plansRepo.getPlanById({ user: DENTIST }, draft.plan.id);
    expect(planAfterPartialPayments?.plan.status).toBe("aprovado");

    // Recepção não cancela título financeiro; Gestor liquida 3ª parcela em dinheiro
    await expect(
      financeRepo.cancelTransaction({ user: RECEPTIONIST }, approved.transactions[2]!.id, {
        cancel_reason: "Teste RBAC",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await financeRepo.settleTransaction({ user: GESTOR }, approved.transactions[2]!.id, {
      payment_method: "dinheiro",
    });

    // Reconciliação total ao centavo no caixa realizado
    const finalTxs = await financeRepo.listTransactions({ user: GESTOR });
    const reconciliation = reconcilePlanFinancials(
      approved.plan.total_cents,
      finalTxs.filter((tx) => tx.treatment_plan_id === approved.plan.id),
    );
    expect(reconciliation).toEqual({
      planTotalCents: 10001,
      billedCents: 10001,
      paidCents: 10001,
      pendingCents: 0,
      cancelledCents: 0,
      isReconciled: true,
    });
    expect(computeCashflowSummary(finalTxs).totalIncomeCents).toBe(10001);

    // Isolamento cross-tenant no financeiro
    expect(await financeRepo.listTransactions({ user: OTHER_CLINIC_GESTOR })).toEqual([]);

    // 5. Dentista vincula evolução SOAP para concluir todos os itens (atualizando dente 26) e encerra consulta
    for (const item of approved.items) {
      await plansRepo.updateItemStatus({ user: DENTIST }, approved.plan.id, item.id, {
        status: "concluido",
        clinical_evolution_id: evolution.id,
        odontogram_update_state: item.tooth_fdi ? "restaurado" : undefined,
      });
    }
    const completedPlan = await plansRepo.getPlanById({ user: DENTIST }, approved.plan.id);
    expect(completedPlan?.plan.status).toBe("concluido");

    const toothRecords = await odontogramRepo.listRecords({ user: DENTIST }, patient.id);
    expect(toothRecords.filter((r) => r.active && r.state === "restaurado")).toHaveLength(1);
    expect(toothRecords.filter((r) => !r.active && r.state === "cariado")).toHaveLength(1);

    const finishedAppointment = await scheduleRepo.transitionStatus(
      { user: DENTIST },
      appointment.id,
      "concluido",
    );
    expect(finishedAppointment.status).toBe("concluido");
  });
});
