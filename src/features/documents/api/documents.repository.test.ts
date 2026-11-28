import { describe, expect, it } from "vitest";
import type { Patient, ToothFDI, User } from "@/shared/types/domain";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { toCents } from "@/shared/lib/money";
import { createInMemoryTreatmentPlansRepository } from "@/features/treatment-plans";
import {
  DOCUMENTS_REPOSITORY_MODE,
  createInMemoryDocumentsRepository,
} from "@/features/documents/api/documents.repository";
import {
  buildCertificateDocument,
  buildContractDocument,
  buildPrescriptionDocument,
  buildTcleDocument,
} from "@/features/documents/lib/document-templates";

const DENTIST: User = {
  id: "dent-1",
  clinic_id: "clinic-a",
  auth_id: "auth-d1",
  full_name: "Dra. Camila Rocha",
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
  full_name: "Ana Paula Costa",
  email: "ana@a.demo",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const OTHER_CLINIC_DENTIST: User = {
  ...DENTIST,
  id: "dent-b",
  clinic_id: "clinic-b",
  email: "camila@b.demo",
};

const PATIENT: Patient = {
  id: "pat-1",
  clinic_id: "clinic-a",
  created_by: "rec-1",
  full_name: "Mariana Nunes",
  cpf: "52998224725",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("InMemoryDocumentsRepository (RBAC, imutabilidade, isolamento e templates)", () => {
  it("inicia vazio em modo demo-in-memory, sem métodos de edição destrutiva ou hard delete", async () => {
    const repo = createInMemoryDocumentsRepository({
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
    });

    expect(DOCUMENTS_REPOSITORY_MODE).toBe("demo-in-memory");
    expect(await repo.listByPatient({ user: DENTIST }, PATIENT.id)).toEqual([]);
    expect("delete" in repo).toBe(false);
    expect("update" in repo).toBe(false);
  });

  it("gera templates puros com auto-preenchimento para receituário, atestado, TCLE e contrato", async () => {
    const plansRepo = createInMemoryTreatmentPlansRepository({
      initialPlans: [],
      initialItems: [],
      initialTransactions: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    const draft = await plansRepo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      title: "Opção A",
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
    const approved = await plansRepo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 2,
      first_due_date: "2026-11-25",
      idempotency_key: "doc-tpl-approve-1",
    });

    const rx = buildPrescriptionDocument({
      clinic: { name: "Vitalis Odonto" },
      patient: PATIENT,
      professional: { full_name: DENTIST.full_name, cro: DENTIST.cro },
      items: [{ medication: "Amoxicilina 500mg", dosage: "1 cápsula 8/8h", duration: "7 dias" }],
      issueDate: "2026-11-22",
    });
    expect(rx.body).toContain("Mariana Nunes");
    expect(rx.body).toContain("529.982.247-25");
    expect(rx.body).toContain("Amoxicilina 500mg");
    expect(rx.body).toContain("CRO-PA 4120");

    const certWithoutAuth = buildCertificateDocument({
      clinic: { name: "Vitalis Odonto" },
      patient: PATIENT,
      professional: { full_name: DENTIST.full_name, cro: DENTIST.cro },
      days: 2,
      cidCode: "K04.0",
      cidAuthorized: false,
      issueDate: "2026-11-22",
    });
    expect(certWithoutAuth.body).toContain("2 dias");
    expect(certWithoutAuth.body).not.toContain("K04.0");

    const certWithAuth = buildCertificateDocument({
      clinic: { name: "Vitalis Odonto" },
      patient: PATIENT,
      professional: { full_name: DENTIST.full_name, cro: DENTIST.cro },
      days: 2,
      cidCode: "K04.0",
      cidAuthorized: true,
      issueDate: "2026-11-22",
    });
    expect(certWithAuth.body).toContain("K04.0");

    const tcle = buildTcleDocument({
      clinic: { name: "Vitalis Odonto" },
      patient: PATIENT,
      professional: { full_name: DENTIST.full_name, cro: DENTIST.cro },
      procedureSummary: "Exodontia dente 48",
      issueDate: "2026-11-22",
    });
    expect(tcle.body).toContain("Exodontia dente 48");
    expect(tcle.body).toContain("529.982.247-25");

    const contract = buildContractDocument({
      clinic: { name: "Vitalis Odonto" },
      patient: PATIENT,
      professional: { full_name: DENTIST.full_name, cro: DENTIST.cro },
      planDetails: approved,
      issueDate: "2026-11-22",
    });
    expect(contract.body).toContain("Restauração em resina composta");
    expect(contract.body).toContain("Parcela 1/2");
    expect(contract.body).toContain("25/11/2026");
  });

  it("bloqueia recepção para criar/ler documentos clínicos e permite contrato vinculado a plano aprovado", async () => {
    const plansRepo = createInMemoryTreatmentPlansRepository({
      initialPlans: [],
      initialItems: [],
      initialTransactions: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    const draftPlan = await plansRepo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          procedure_code: "PROF-LIMP",
          procedure_name: "Profilaxia",
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(18000),
        },
      ],
    });
    const approvedPlan = await plansRepo.approvePlan({ user: DENTIST }, draftPlan.plan.id, {
      installment_count: 1,
      first_due_date: "2026-11-25",
      idempotency_key: "doc-rbac-approve-1",
    });
    const unapprovedDraft = await plansRepo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          procedure_code: "DIAG-AVAL",
          procedure_name: "Avaliação",
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(10000),
        },
      ],
    });

    const docsRepo = createInMemoryDocumentsRepository({
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
      getPlanById: (actor, planId) => plansRepo.getPlanById({ user: actor.user }, planId),
      nowProvider: () => new Date("2026-11-22T15:30:00.000Z"),
    });

    // Dentista emite receituário, atestado e TCLE
    const prescription = await docsRepo.createDocument({ user: DENTIST }, PATIENT.id, {
      type: "receituario",
      title: "Receituário — Mariana",
      body: "Uso oral: Dipirona 500mg a cada 6 horas por 3 dias.",
      metadata: {
        prescription_items: [{ medication: "Dipirona 500mg", dosage: "1 comp 6/6h" }],
      },
    });

    // Atestado com CID sem autorização é rejeitado
    await expect(
      docsRepo.createDocument({ user: DENTIST }, PATIENT.id, {
        type: "atestado",
        title: "Atestado",
        body: "Atesto para os devidos fins comparecimento odontológico.",
        metadata: { certificate_days: 1, cid_code: "K04.0", cid_authorized: false },
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const certificate = await docsRepo.createDocument({ user: DENTIST }, PATIENT.id, {
      type: "atestado",
      title: "Atestado — Mariana",
      body: "Atesto para os devidos fins necessidade de repouso de 1 dia.",
      metadata: { certificate_days: 1, cid_code: "K04.0", cid_authorized: true },
    });

    const tcle = await docsRepo.createDocument({ user: DENTIST }, PATIENT.id, {
      type: "tcle",
      title: "TCLE — Profilaxia",
      body: "Declaro estar ciente dos esclarecimentos do procedimento odontológico.",
    });

    // Recepção é bloqueada de emitir receituário, atestado e TCLE
    await expect(
      docsRepo.createDocument({ user: RECEPTIONIST }, PATIENT.id, {
        type: "receituario",
        title: "Receita indevida",
        body: "Tentativa de prescrição pela recepção.",
        metadata: {
          prescription_items: [{ medication: "Dipirona", dosage: "1 comp" }],
        },
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      docsRepo.createDocument({ user: RECEPTIONIST }, PATIENT.id, {
        type: "atestado",
        title: "Atestado indevido",
        body: "Tentativa de atestado pela recepção.",
        metadata: { certificate_days: 1 },
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      docsRepo.createDocument({ user: RECEPTIONIST }, PATIENT.id, {
        type: "tcle",
        title: "TCLE indevido",
        body: "Tentativa de TCLE pela recepção.",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Contrato vinculado a rascunho não aprovado é bloqueado
    await expect(
      docsRepo.createDocument({ user: RECEPTIONIST }, PATIENT.id, {
        type: "contrato",
        treatment_plan_id: unapprovedDraft.plan.id,
        title: "Contrato rascunho",
        body: "Contrato tentando vincular orçamento ainda não aprovado.",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Recepção pode emitir contrato para plano aprovado na mesma clínica/paciente
    const contract = await docsRepo.createDocument({ user: RECEPTIONIST }, PATIENT.id, {
      type: "contrato",
      treatment_plan_id: approvedPlan.plan.id,
      title: "Contrato Odontológico — Mariana",
      body: "Contrato de prestação de serviços referente ao plano aprovado.",
    });
    expect(contract.type).toBe("contrato");
    expect(contract.treatment_plan_id).toBe(approvedPlan.plan.id);

    // Dentista vê todos os 4 documentos
    const dentistList = await docsRepo.listByPatient({ user: DENTIST }, PATIENT.id);
    expect(dentistList).toHaveLength(4);

    // Recepção vê APENAS o contrato na listagem (nunca conteúdo clínico!)
    const receptionList = await docsRepo.listByPatient({ user: RECEPTIONIST }, PATIENT.id);
    expect(receptionList).toHaveLength(1);
    expect(receptionList[0]?.id).toBe(contract.id);

    // Recepção pode abrir o contrato por ID, mas recebe ForbiddenError em qualquer documento clínico
    expect((await docsRepo.getById({ user: RECEPTIONIST }, contract.id))?.id).toBe(contract.id);
    await expect(docsRepo.getById({ user: RECEPTIONIST }, prescription.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(docsRepo.getById({ user: RECEPTIONIST }, certificate.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(docsRepo.getById({ user: RECEPTIONIST }, tcle.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    // Isolamento cross-tenant
    await expect(
      docsRepo.listByPatient({ user: OTHER_CLINIC_DENTIST }, PATIENT.id),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(await docsRepo.getById({ user: OTHER_CLINIC_DENTIST }, contract.id)).toBeNull();
  });
});
