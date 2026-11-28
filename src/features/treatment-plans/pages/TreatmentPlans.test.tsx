import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClinicalEvolution,
  Clinic,
  OdontogramRecord,
  Patient,
  ToothFDI,
  User,
} from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { AnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";
import type { EvolutionsRepository } from "@/features/clinical/evolutions/api/evolutions.repository";
import type { OdontogramRepository } from "@/features/odontogram/api/odontogram.repository";
import type { TreatmentPlansRepository } from "@/features/treatment-plans/api/treatment-plans.repository";
import { AppLayout } from "@/app/layouts/AppLayout";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PrintLayout } from "@/app/layouts/PrintLayout";
import { OdontogramPage } from "@/features/odontogram/pages/OdontogramPage";
import { TreatmentPlanListPage } from "@/features/treatment-plans/pages/TreatmentPlanListPage";
import { TreatmentPlanDetailPage } from "@/features/treatment-plans/pages/TreatmentPlanDetailPage";
import { BudgetPrintView } from "@/features/treatment-plans/components/BudgetPrintView";

const CLINIC: Clinic = {
  id: "clinic-test",
  name: "Vitalis Odonto Teste",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

const DENTIST: User = {
  id: "dent-1",
  clinic_id: CLINIC.id,
  auth_id: "auth-d1",
  full_name: "Dra. Camila Rocha",
  email: "camila@vitalis.test",
  roles: ["dentista"],
  cro: "CRO-PA 4120",
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const RECEPTIONIST: User = {
  id: "rec-1",
  clinic_id: CLINIC.id,
  auth_id: "auth-r1",
  full_name: "Ana Recepção",
  email: "ana@vitalis.test",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const PATIENT: Patient = {
  id: "pat-1",
  clinic_id: CLINIC.id,
  created_by: RECEPTIONIST.id,
  full_name: "Mariana Figueiredo Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-02-01T12:00:00.000Z",
  updated_at: "2026-02-01T12:00:00.000Z",
};

const INITIAL_ODO_RECORDS: OdontogramRecord[] = [
  {
    id: "odo-caries-26",
    clinic_id: CLINIC.id,
    patient_id: PATIENT.id,
    created_by: DENTIST.id,
    tooth_fdi: "26" as ToothFDI,
    faces: ["M", "O/I"],
    whole_tooth: false,
    state: "cariado",
    active: true,
    created_at: "2026-11-20T10:00:00.000Z",
  },
];

const INITIAL_EVOLUTION: ClinicalEvolution = {
  id: "evo-1",
  clinic_id: CLINIC.id,
  patient_id: PATIENT.id,
  author_id: DENTIST.id,
  subjective: "Sem queixas",
  objective: "Restauração concluída dente 26",
  assessment: "Restauração finalizada",
  plan: "Retorno em 6 meses",
  created_at: "2026-11-22T12:00:00.000Z",
};

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  getPatientById: vi.fn(),
  getCurrentAnamnesis: vi.fn<AnamnesisRepository["getCurrent"]>(),
  getAlertSummary: vi.fn<AnamnesisRepository["getAlertSummary"]>(),
  listEvolutions: vi.fn<EvolutionsRepository["listByPatient"]>(),
  listRecords: vi.fn<OdontogramRepository["listRecords"]>(),
  getRecordById: vi.fn<OdontogramRepository["getRecordById"]>(),
  addRecord: vi.fn<OdontogramRepository["addRecord"]>(),
  closeRecord: vi.fn<OdontogramRepository["closeRecord"]>(),
  listPreliminaryPlanItems: vi.fn<OdontogramRepository["listPreliminaryPlanItems"]>(),
  addPreliminaryPlanItem: vi.fn<OdontogramRepository["addPreliminaryPlanItem"]>(),
  consumePreliminaryPlanItems: vi.fn<OdontogramRepository["consumePreliminaryPlanItems"]>(),
  listClinicPlans: vi.fn<TreatmentPlansRepository["listClinicPlans"]>(),
  listPlansByPatient: vi.fn<TreatmentPlansRepository["listPlansByPatient"]>(),
  getPlanById: vi.fn<TreatmentPlansRepository["getPlanById"]>(),
  listPendingItemsForPatient: vi.fn<TreatmentPlansRepository["listPendingItemsForPatient"]>(),
  createDraftPlan: vi.fn<TreatmentPlansRepository["createDraftPlan"]>(),
  updateDraftPlan: vi.fn<TreatmentPlansRepository["updateDraftPlan"]>(),
  createRevisionDraft: vi.fn<TreatmentPlansRepository["createRevisionDraft"]>(),
  createAlternativeOption: vi.fn<TreatmentPlansRepository["createAlternativeOption"]>(),
  approvePlan: vi.fn<TreatmentPlansRepository["approvePlan"]>(),
  updateItemStatus: vi.fn<TreatmentPlansRepository["updateItemStatus"]>(),
}));

vi.mock("@/features/auth/api/auth.repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/auth/api/auth.repository")>();
  return {
    ...actual,
    authRepository: {
      ...actual.authRepository,
      getSession: mocks.getSession,
    },
  };
});

vi.mock("@/features/patients/api/patients.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/patients/api/patients.repository")>();
  return {
    ...actual,
    patientsRepository: {
      ...actual.patientsRepository,
      getById: mocks.getPatientById,
    },
  };
});

vi.mock("@/features/clinical/anamnesis/api/anamnesis.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/clinical/anamnesis/api/anamnesis.repository")>();
  return {
    ...actual,
    anamnesisRepository: {
      ...actual.anamnesisRepository,
      getCurrent: mocks.getCurrentAnamnesis,
      getAlertSummary: mocks.getAlertSummary,
    },
  };
});

vi.mock("@/features/clinical/evolutions/api/evolutions.repository", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/clinical/evolutions/api/evolutions.repository")
    >();
  return {
    ...actual,
    evolutionsRepository: {
      ...actual.evolutionsRepository,
      listByPatient: mocks.listEvolutions,
    },
  };
});

vi.mock("@/features/odontogram/api/odontogram.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/odontogram/api/odontogram.repository")>();
  return {
    ...actual,
    odontogramRepository: {
      listRecords: mocks.listRecords,
      getRecordById: mocks.getRecordById,
      addRecord: mocks.addRecord,
      closeRecord: mocks.closeRecord,
      listPreliminaryPlanItems: mocks.listPreliminaryPlanItems,
      addPreliminaryPlanItem: mocks.addPreliminaryPlanItem,
      consumePreliminaryPlanItems: mocks.consumePreliminaryPlanItems,
    },
  };
});

vi.mock("@/features/treatment-plans/api/treatment-plans.repository", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/treatment-plans/api/treatment-plans.repository")
    >();
  return {
    ...actual,
    treatmentPlansRepository: {
      listClinicPlans: mocks.listClinicPlans,
      listPlansByPatient: mocks.listPlansByPatient,
      getPlanById: mocks.getPlanById,
      listPendingItemsForPatient: mocks.listPendingItemsForPatient,
      createDraftPlan: mocks.createDraftPlan,
      updateDraftPlan: mocks.updateDraftPlan,
      createRevisionDraft: mocks.createRevisionDraft,
      createAlternativeOption: mocks.createAlternativeOption,
      approvePlan: mocks.approvePlan,
      updateItemStatus: mocks.updateItemStatus,
    },
  };
});

import { createInMemoryOdontogramRepository } from "@/features/odontogram/api/odontogram.repository";
import { createInMemoryTreatmentPlansRepository } from "@/features/treatment-plans/api/treatment-plans.repository";
import { deriveClinicalAlerts } from "@/features/clinical";

function renderApp(initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
    </QueryClientProvider>
  );

  return {
    queryClient,
    ...render(
      <Routes>
        <Route
          path="/orcamentos/:planId/imprimir"
          element={
            <PrintLayout>
              <BudgetPrintView />
            </PrintLayout>
          }
        />
        <Route path="/" element={<AppLayout />}>
          <Route path="pacientes/:patientId" element={<PatientLayout />}>
            <Route path="odontograma" element={<OdontogramPage />} />
            <Route path="planos" element={<TreatmentPlanListPage />} />
            <Route path="planos/:planId" element={<TreatmentPlanDetailPage />} />
          </Route>
        </Route>
      </Routes>,
      { wrapper: Wrapper },
    ),
  };
}

describe("TreatmentPlans — odontograma → orçamento → comparativo A/B → aprovação parcial → impressão A4", () => {
  beforeEach(() => {
    const odoRepo = createInMemoryOdontogramRepository({
      initialRecords: INITIAL_ODO_RECORDS,
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T14:00:00.000Z"),
    });

    const planRepo = createInMemoryTreatmentPlansRepository({
      initialPlans: [],
      initialItems: [],
      initialTransactions: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      listEvolutionsByPatient: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? [INITIAL_EVOLUTION] : [],
      getOdontogramRecordById: (actor, patId, recId) => odoRepo.getRecordById(actor, patId, recId),
      consumePreliminaryPlanItems: (actor, patId, recordIds) =>
        odoRepo.consumePreliminaryPlanItems(actor, patId, { recordIds }),
      applyOdontogramCompletion: (actor, patId, update) => odoRepo.addRecord(actor, patId, update),
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    mocks.getSession.mockResolvedValue({ user: DENTIST, clinic: CLINIC, mode: "demo" });
    mocks.getPatientById.mockResolvedValue(PATIENT);
    mocks.getCurrentAnamnesis.mockResolvedValue(null);
    mocks.getAlertSummary.mockResolvedValue(deriveClinicalAlerts(null));
    mocks.listEvolutions.mockResolvedValue([INITIAL_EVOLUTION]);

    mocks.listRecords.mockImplementation((actor, id) => odoRepo.listRecords(actor, id));
    mocks.getRecordById.mockImplementation((actor, id, recId) =>
      odoRepo.getRecordById(actor, id, recId),
    );
    mocks.addRecord.mockImplementation((actor, id, input) => odoRepo.addRecord(actor, id, input));
    mocks.closeRecord.mockImplementation((actor, id, recId) =>
      odoRepo.closeRecord(actor, id, recId),
    );
    mocks.listPreliminaryPlanItems.mockImplementation((actor, id) =>
      odoRepo.listPreliminaryPlanItems(actor, id),
    );
    mocks.addPreliminaryPlanItem.mockImplementation((actor, id, input) =>
      odoRepo.addPreliminaryPlanItem(actor, id, input),
    );
    mocks.consumePreliminaryPlanItems.mockImplementation((actor, id, input) =>
      odoRepo.consumePreliminaryPlanItems(actor, id, input),
    );

    mocks.listClinicPlans.mockImplementation((actor) => planRepo.listClinicPlans(actor));
    mocks.listPlansByPatient.mockImplementation((actor, id) =>
      planRepo.listPlansByPatient(actor, id),
    );
    mocks.getPlanById.mockImplementation((actor, id) => planRepo.getPlanById(actor, id));
    mocks.listPendingItemsForPatient.mockImplementation((actor, id) =>
      planRepo.listPendingItemsForPatient(actor, id),
    );
    mocks.createDraftPlan.mockImplementation((actor, id, input) =>
      planRepo.createDraftPlan(actor, id, input),
    );
    mocks.updateDraftPlan.mockImplementation((actor, id, input) =>
      planRepo.updateDraftPlan(actor, id, input),
    );
    mocks.createRevisionDraft.mockImplementation((actor, id) =>
      planRepo.createRevisionDraft(actor, id),
    );
    mocks.createAlternativeOption.mockImplementation((actor, id, title) =>
      planRepo.createAlternativeOption(actor, id, title),
    );
    mocks.approvePlan.mockImplementation((actor, id, input) =>
      planRepo.approvePlan(actor, id, input),
    );
    mocks.updateItemStatus.mockImplementation((actor, pId, iId, input) =>
      planRepo.updateItemStatus(actor, pId, iId, input),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("integra odontograma → plano → desconto auditável → prévia com resto em centavos → aprovação e fila da recepção", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderApp([`/pacientes/${PATIENT.id}/odontograma`]);

    // 1. Selecionar dente 26 com cárie e enviar ao plano
    const tooth26 = await screen.findByRole("button", { name: /^Dente 26:/i });
    await user.click(tooth26);
    await user.click(screen.getByRole("button", { name: "Adicionar ao plano" }));

    const openPlansLink = await screen.findByRole("link", { name: "Abrir planos e orçamento" });
    await user.click(openPlansLink);

    // 2. Na lista de planos, criar orçamento importando item do odontograma
    const importDraftBtn = await screen.findByRole("button", {
      name: /Criar orçamento com itens do odontograma \(1\)/i,
    });
    await user.click(importDraftBtn);

    // 3. No builder, ajustar desconto para deixar total = R$ 100,01 (10001 cents — 54,54% > 10% exige justificativa) e parcelar em 3x
    const discountInput = await screen.findByLabelText("Desconto (R$)");
    await user.clear(discountInput);
    await user.type(discountInput, "119,99");

    const discountReasonInput = await screen.findByLabelText(/Justificativa do desconto/i);
    await user.type(discountReasonInput, "Desconto especial aprovado pela coordenação");

    await user.click(screen.getByRole("combobox", { name: "Parcelas" }));
    await user.click(await screen.findByRole("option", { name: "3x" }));

    // Prévia reconciliada ao centavo: 10001 / 3 => 33,34 + 33,34 + 33,33
    expect(screen.getAllByText(/R\$\s*33,34/)).toHaveLength(2);
    expect(screen.getByText(/R\$\s*33,33/)).toBeInTheDocument();
    expect(screen.getByText(/Soma:\s*R\$\s*100,01/)).toBeInTheDocument();

    // 4. Abrir modal de aprovação e confirmar geração atômica das parcelas
    await user.click(screen.getByRole("button", { name: "Aprovar orçamento e gerar parcelas" }));
    const confirmApprovalBtn = await screen.findByRole("button", { name: "Confirmar aprovação" });
    await user.click(confirmApprovalBtn);

    await waitFor(() => {
      expect(screen.getByText("Aprovado")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Salvar rascunho" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Nova revisão \(rascunho\)/i })).toBeInTheDocument();
    expect(screen.getAllByText("Pendente")).toHaveLength(3);

    // 5. Verificar visão da recepção na lista de planos (fila OR-07 sem edição clínica)
    mocks.getSession.mockResolvedValue({ user: RECEPTIONIST, clinic: CLINIC, mode: "demo" });
    await queryClient.invalidateQueries();
    await user.click(screen.getByRole("link", { name: "Todos os planos" }));

    expect(
      await screen.findByText(/Próximos itens pendentes para agendar \(1\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Restauração dente 26 (M, O)")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Novo orçamento" })).not.toBeInTheDocument();
    });
  });

  it("permite multiplicar procedimento por dentes FDI, criar opção comparativa A/B e executar aprovação parcial com novo rascunho", async () => {
    const user = userEvent.setup();
    const created = await mocks.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      title: "Opção A — Estética",
      items: [],
    });

    renderApp([`/pacientes/${PATIENT.id}/planos/${created.plan.id}`]);

    // 1. Multiplicar procedimento por dentes selecionados (11 e 21)
    const multiplyBtn = await screen.findByRole("button", {
      name: "Multiplicar por dentes selecionados",
    });
    await user.click(multiplyBtn);

    const multiplyDialog = await screen.findByRole("dialog");
    await user.click(within(multiplyDialog).getByRole("button", { name: "Selecionar dente 11" }));
    await user.click(within(multiplyDialog).getByRole("button", { name: "Selecionar dente 21" }));
    expect(within(multiplyDialog).getByText(/R\$\s*440,00/)).toBeInTheDocument();
    await user.click(within(multiplyDialog).getByRole("button", { name: "Aplicar ao orçamento" }));

    // 2 linhas adicionadas (Dente 11 e Dente 21)
    expect(await screen.findByText("Dente 11 (inteiro)")).toBeInTheDocument();
    expect(screen.getByText("Dente 21 (inteiro)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    await waitFor(() => {
      expect(mocks.updateDraftPlan).toHaveBeenCalled();
    });

    // 2. Criar opção comparativa B e conferir comparação lado a lado na listagem
    await user.click(screen.getByRole("button", { name: "Criar opção comparativa" }));
    await screen.findByText(/Orçamento — Opção B/i);

    await user.click(screen.getByRole("link", { name: "Todos os planos" }));
    expect(await screen.findByText(/Orçamento comparativo \(2 opções\)/i)).toBeInTheDocument();
    expect(screen.getByText("Opção A — Estética")).toBeInTheDocument();
    expect(screen.getByText("Opção B")).toBeInTheDocument();

    // 3. Abrir Opção A e aprovar parcialmente apenas 1 dos 2 dentes, criando rascunho restante
    const openLinks = screen.getAllByRole("link", { name: "Abrir orçamento" });
    await user.click(openLinks[0]!);

    await screen.findByText("Orçamento — Opção A — Estética");
    await user.click(screen.getByRole("button", { name: "Aprovar orçamento e gerar parcelas" }));

    const approvalDialog = await screen.findByRole("dialog");
    const itemCheckboxes = within(approvalDialog).getAllByRole("checkbox");
    // Desmarcar o 2º procedimento (Dente 21)
    await user.click(itemCheckboxes[1]!);

    // Prévia recalculada em tempo real: apenas 1 item de R$ 220,00
    expect(
      within(approvalDialog).getByText(/Criar novo rascunho com itens não aprovados \(1 item/i),
    ).toBeInTheDocument();
    expect(within(approvalDialog).getAllByText(/R\$\s*220,00/).length).toBeGreaterThanOrEqual(2);

    await user.click(within(approvalDialog).getByRole("button", { name: "Confirmar aprovação" }));

    expect(
      await screen.findByRole("link", { name: "Abrir rascunho pendente" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Itens pendentes de aprovação")).toBeInTheDocument();
  });

  it("exibe BudgetPrintView A4 sem navegação do app e aciona window.print()", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const repo = mocks;
    // Cria plano diretamente no mock compartilhado antes de abrir a rota de impressão
    const created = await repo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          procedure_code: "REST-RES",
          procedure_name: "Restauração em resina composta",
          tooth_fdi: "16" as ToothFDI,
          faces: ["O/I"],
          quantity: 1,
          unit_price_cents: toCents(25000),
        },
      ],
    });
    await repo.approvePlan({ user: DENTIST }, created.plan.id, {
      installment_count: 2,
      first_due_date: "2026-11-25",
      idempotency_key: "print-test-key",
    });

    renderApp([`/orcamentos/${created.plan.id}/imprimir`]);

    const printArticle = await screen.findByRole("article", {
      name: "Orçamento odontológico A4",
    });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(within(printArticle).getByText("Vitalis Odonto Teste")).toBeInTheDocument();
    expect(within(printArticle).getAllByText("Mariana Figueiredo Nunes")).toHaveLength(2);
    expect(within(printArticle).getAllByText("CRO-PA 4120")).toHaveLength(2);
    expect(within(printArticle).getByText("Restauração em resina composta")).toBeInTheDocument();
    expect(within(printArticle).getByText("16 · O")).toBeInTheDocument();
    expect(within(printArticle).getAllByText(/R\$\s*125,00/)).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Imprimir / Salvar PDF" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("exibe duração estimada do catálogo e link 'Agendar próxima etapa' pré-preenchido na fila da recepção", async () => {
    const created = await mocks.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      items: [
        {
          procedure_code: "ENDO-CAN",
          procedure_name: "Tratamento endodôntico (canal)",
          tooth_fdi: "16" as ToothFDI,
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(68000),
        },
        {
          procedure_code: "CUSTOM-OUTRO",
          procedure_name: "Ajuste oclusal personalizado",
          faces: [],
          quantity: 1,
          unit_price_cents: toCents(15000),
        },
      ],
    });
    await mocks.approvePlan({ user: DENTIST }, created.plan.id, {
      installment_count: 1,
      first_due_date: "2026-11-25",
      idempotency_key: "smart-queue-test-key",
    });

    mocks.getSession.mockResolvedValue({ user: RECEPTIONIST, clinic: CLINIC, mode: "demo" });
    renderApp([`/pacientes/${PATIENT.id}/planos`]);

    expect(
      await screen.findByText(/Próximos itens pendentes para agendar \(2\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Duração estimada: 90 min")).toBeInTheDocument();
    expect(screen.getByText("Duração estimada: 30 min")).toBeInTheDocument();

    const scheduleLinks = screen.getAllByRole("link", { name: "Agendar próxima etapa" });
    expect(scheduleLinks).toHaveLength(2);

    expect(scheduleLinks[0]).toHaveAttribute(
      "href",
      `/agenda?novo=1&patientId=${PATIENT.id}&dentistId=${DENTIST.id}&duration=90&reason=${encodeURIComponent("Tratamento endodôntico (canal) — Dente 16")}`,
    );
    expect(scheduleLinks[1]).toHaveAttribute(
      "href",
      `/agenda?novo=1&patientId=${PATIENT.id}&dentistId=${DENTIST.id}&duration=30&reason=${encodeURIComponent("Ajuste oclusal personalizado")}`,
    );
  });
});
