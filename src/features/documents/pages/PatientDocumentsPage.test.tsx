import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Clinic, Patient, ToothFDI, User } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { AnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";
import type { TreatmentPlansRepository } from "@/features/treatment-plans/api/treatment-plans.repository";
import type { DocumentsRepository } from "@/features/documents/api/documents.repository";
import { AppLayout } from "@/app/layouts/AppLayout";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PrintLayout } from "@/app/layouts/PrintLayout";
import { PatientDocumentsPage } from "@/features/documents/pages/PatientDocumentsPage";
import { DocumentPrintView } from "@/features/documents/components/DocumentPrintView";

const CLINIC: Clinic = {
  id: "clinic-docs-test",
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
  full_name: "Ana Paula Costa",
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
  cpf: "52998224725",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-02-01T12:00:00.000Z",
  updated_at: "2026-02-01T12:00:00.000Z",
};

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  getPatientById: vi.fn(),
  getAlertSummary: vi.fn<AnamnesisRepository["getAlertSummary"]>(),
  listPlansByPatient: vi.fn<TreatmentPlansRepository["listPlansByPatient"]>(),
  getPlanById: vi.fn<TreatmentPlansRepository["getPlanById"]>(),
  listByPatient: vi.fn<DocumentsRepository["listByPatient"]>(),
  getById: vi.fn<DocumentsRepository["getById"]>(),
  createDocument: vi.fn<DocumentsRepository["createDocument"]>(),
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
      getAlertSummary: mocks.getAlertSummary,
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
      ...actual.treatmentPlansRepository,
      listPlansByPatient: mocks.listPlansByPatient,
      getPlanById: mocks.getPlanById,
    },
  };
});

vi.mock("@/features/documents/api/documents.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/documents/api/documents.repository")>();
  return {
    ...actual,
    documentsRepository: {
      listByPatient: mocks.listByPatient,
      getById: mocks.getById,
      createDocument: mocks.createDocument,
    },
  };
});

import { deriveClinicalAlerts } from "@/features/clinical";
import { createInMemoryTreatmentPlansRepository } from "@/features/treatment-plans/api/treatment-plans.repository";
import { createInMemoryDocumentsRepository } from "@/features/documents/api/documents.repository";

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
          path="/documentos/:documentId/imprimir"
          element={
            <PrintLayout>
              <DocumentPrintView />
            </PrintLayout>
          }
        />
        <Route path="/" element={<AppLayout />}>
          <Route path="pacientes/:patientId" element={<PatientLayout />}>
            <Route path="documentos" element={<PatientDocumentsPage />} />
          </Route>
        </Route>
      </Routes>,
      { wrapper: Wrapper },
    ),
  };
}

describe("PatientDocumentsPage & DocumentPrintView — emissão A4 e RBAC", () => {
  let plansRepo: ReturnType<typeof createInMemoryTreatmentPlansRepository>;
  let docsRepo: ReturnType<typeof createInMemoryDocumentsRepository>;

  beforeEach(async () => {
    plansRepo = createInMemoryTreatmentPlansRepository({
      initialPlans: [],
      initialItems: [],
      initialTransactions: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    const draft = await plansRepo.createDraftPlan({ user: DENTIST }, PATIENT.id, {
      title: "Plano Aprovado A4",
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
    await plansRepo.approvePlan({ user: DENTIST }, draft.plan.id, {
      installment_count: 2,
      first_due_date: "2026-11-25",
      idempotency_key: "docs-ui-approve-1",
    });

    docsRepo = createInMemoryDocumentsRepository({
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      getPlanById: (actor, planId) => plansRepo.getPlanById({ user: actor.user }, planId),
      nowProvider: () => new Date("2026-11-22T16:00:00.000Z"),
    });

    mocks.getSession.mockResolvedValue({ user: DENTIST, clinic: CLINIC, mode: "demo" });
    mocks.getPatientById.mockResolvedValue(PATIENT);
    mocks.getAlertSummary.mockResolvedValue(deriveClinicalAlerts(null));
    mocks.listPlansByPatient.mockImplementation((actor, id) =>
      plansRepo.listPlansByPatient(actor, id),
    );
    mocks.getPlanById.mockImplementation((actor, id) => plansRepo.getPlanById(actor, id));
    mocks.listByPatient.mockImplementation((actor, id) => docsRepo.listByPatient(actor, id));
    mocks.getById.mockImplementation((actor, id) => docsRepo.getById(actor, id));
    mocks.createDocument.mockImplementation((actor, id, input) =>
      docsRepo.createDocument(actor, id, input),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("dentista emite Receituário e Contrato A4 e imprime via DocumentPrintView", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    renderApp([`/pacientes/${PATIENT.id}/documentos`]);

    // 1. Emitir Receituário
    await user.click(await screen.findByRole("button", { name: "Emitir Receituário" }));
    const rxDialog = await screen.findByRole("dialog");

    await user.type(within(rxDialog).getByLabelText("Medicamento *"), "Amoxicilina 500mg");
    await user.type(within(rxDialog).getByLabelText("Posologia *"), "1 cápsula a cada 8 horas");
    await user.type(within(rxDialog).getByLabelText("Duração"), "7 dias");

    await user.click(within(rxDialog).getByRole("button", { name: "Emitir documento" }));

    expect(
      await screen.findByText(/Receituário Odontológico — Mariana Figueiredo Nunes/i),
    ).toBeInTheDocument();

    // 2. Emitir Contrato vinculado ao plano aprovado
    await user.click(screen.getByRole("button", { name: "Emitir Contrato" }));
    const contractDialog = await screen.findByRole("dialog");
    const contractTextarea = within(contractDialog).getByLabelText(
      /Texto do documento/i,
    ) as HTMLTextAreaElement;
    expect(contractTextarea.value).toContain("Restauração em resina composta");
    expect(contractTextarea.value).toContain("Parcela 1/2");
    await user.click(within(contractDialog).getByRole("button", { name: "Emitir documento" }));

    expect(
      await screen.findByText(/Contrato Odontológico — Plano Aprovado A4/i),
    ).toBeInTheDocument();

    // 3. Emitir Atestado validando autorização de CID e TCLE
    await user.click(screen.getByRole("button", { name: "Emitir Atestado" }));
    const certDialog = await screen.findByRole("dialog");
    await user.type(within(certDialog).getByLabelText("Código CID-10 (opcional)"), "K04.0");
    await user.click(within(certDialog).getByRole("button", { name: "Emitir documento" }));
    expect(
      await within(certDialog).findByText(
        /A inclusão do CID no atestado exige autorização expressa do paciente/i,
      ),
    ).toBeInTheDocument();
    await user.click(
      within(certDialog).getByLabelText(/Paciente autorizou expressamente exibir o CID/i),
    );
    await user.click(within(certDialog).getByRole("button", { name: "Emitir documento" }));
    expect(
      await screen.findByText(/Atestado Odontológico — Mariana Figueiredo Nunes/i),
    ).toBeInTheDocument();

    // 4. Abrir impressão A4 do primeiro documento listado
    const printLinks = screen.getAllByRole("link", { name: "Imprimir A4" });
    await user.click(printLinks[0]!);

    const printArticle = await screen.findByRole("article", {
      name: "Documento odontológico A4",
    });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(within(printArticle).getByText("Vitalis Odonto Teste")).toBeInTheDocument();
    expect(within(printArticle).getAllByText("CRO-PA 4120").length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole("button", { name: "Imprimir / Salvar PDF" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("recepção vê e emite apenas contratos, ficando bloqueada de documentos clínicos na UI e impressão direta", async () => {
    const user = userEvent.setup();

    // Dentista emite 1 receituário antes da recepção entrar
    const clinicalDoc = await docsRepo.createDocument({ user: DENTIST }, PATIENT.id, {
      type: "receituario",
      title: "Receituário Sigiloso",
      body: "Conteúdo clínico restrito ao cirurgião-dentista.",
      metadata: {
        prescription_items: [{ medication: "Ibuprofeno 600mg", dosage: "1 comp 8/8h" }],
      },
    });

    mocks.getSession.mockResolvedValue({ user: RECEPTIONIST, clinic: CLINIC, mode: "demo" });
    const { unmount } = renderApp([`/pacientes/${PATIENT.id}/documentos`]);

    expect(await screen.findByRole("button", { name: "Emitir Contrato" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Emitir Receituário" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Emitir Atestado" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Emitir TCLE" })).not.toBeInTheDocument();

    // Receituário clínico não aparece para recepção
    await waitFor(() => {
      expect(screen.queryByText("Receituário Sigiloso")).not.toBeInTheDocument();
    });

    // Recepção emite contrato com sucesso
    await user.click(screen.getByRole("button", { name: "Emitir Contrato" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Emitir documento" }));
    expect(
      await screen.findByText(/Contrato Odontológico — Plano Aprovado A4/i),
    ).toBeInTheDocument();

    unmount();

    // Tentativa de acesso direto à impressão A4 do documento clínico exibe acesso restrito
    renderApp([`/documentos/${clinicalDoc.id}/imprimir`]);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
    expect(screen.queryByText("Ibuprofeno 600mg")).not.toBeInTheDocument();
  });
});
