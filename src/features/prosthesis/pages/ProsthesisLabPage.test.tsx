import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Clinic,
  Patient,
  ToothFDI,
  TreatmentItem,
  TreatmentPlan,
  User,
} from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import { createDemoPlansStore, type InMemoryDemoPlansStore } from "@/shared/api/demo-plans-store";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { ProsthesisRepository } from "@/features/prosthesis/api/prosthesis.repository";
import { ProsthesisLabPage } from "@/features/prosthesis/pages/ProsthesisLabPage";

const TEST_CLINIC: Clinic = {
  id: "clinic-lab-test",
  name: "Vitalis Odonto Teste",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

const TEST_DENTISTS: User[] = [
  {
    id: "dent-camila",
    clinic_id: TEST_CLINIC.id,
    auth_id: "auth-dent-1",
    full_name: "Dra. Camila Rocha",
    email: "camila@vitalis.test",
    roles: ["dentista", "gestor"],
    cro: "CRO-PA 4120",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "dent-lucas",
    clinic_id: TEST_CLINIC.id,
    auth_id: "auth-dent-2",
    full_name: "Dr. Lucas Mendes",
    email: "lucas@vitalis.test",
    roles: ["dentista"],
    cro: "CRO-PA 5388",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
];

const TEST_PATIENTS: Patient[] = [
  {
    id: "pat-1",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_DENTISTS[0].id,
    full_name: "Mariana Figueiredo",
    birth_date: "1991-04-18",
    phone_e164: "+5591900000001",
    active: true,
    created_at: "2026-02-01T12:00:00.000Z",
    updated_at: "2026-02-01T12:00:00.000Z",
  },
  {
    id: "pat-2",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_DENTISTS[0].id,
    full_name: "Carlos Eduardo Tavares",
    birth_date: "1978-11-02",
    phone_e164: "+5591900000002",
    active: true,
    created_at: "2026-02-01T12:00:00.000Z",
    updated_at: "2026-02-01T12:00:00.000Z",
  },
];

const mocks = vi.hoisted(() => ({
  activeRepo: null as ProsthesisRepository | null,
  activePlansStore: null as InMemoryDemoPlansStore | null,
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  listPatients: vi.fn(),
  listDentists: vi.fn(),
  listOrders: vi.fn<ProsthesisRepository["listOrders"]>(),
  getById: vi.fn<ProsthesisRepository["getById"]>(),
  createOrder: vi.fn<ProsthesisRepository["createOrder"]>(),
  updateOrder: vi.fn<ProsthesisRepository["updateOrder"]>(),
  transitionStatus: vi.fn<ProsthesisRepository["transitionStatus"]>(),
  archiveOrder: vi.fn<ProsthesisRepository["archiveOrder"]>(),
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
      list: mocks.listPatients,
    },
  };
});

vi.mock("@/features/schedule/api/schedule.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/schedule/api/schedule.repository")>();
  return {
    ...actual,
    scheduleRepository: {
      ...actual.scheduleRepository,
      listDentists: mocks.listDentists,
    },
  };
});

vi.mock("@/shared/api/demo-plans-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/api/demo-plans-store")>();
  return {
    ...actual,
    sharedDemoPlansStore: {
      listPlans: (clinicId: string) => mocks.activePlansStore?.listPlans(clinicId) ?? [],
      listItemsByClinic: (clinicId: string) =>
        mocks.activePlansStore?.listItemsByClinic(clinicId) ?? [],
    },
  };
});

vi.mock("@/features/prosthesis/api/prosthesis.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/prosthesis/api/prosthesis.repository")>();
  return {
    ...actual,
    prosthesisRepository: {
      listOrders: mocks.listOrders,
      getById: mocks.getById,
      createOrder: mocks.createOrder,
      updateOrder: mocks.updateOrder,
      transitionStatus: mocks.transitionStatus,
      archiveOrder: mocks.archiveOrder,
    },
  };
});

import { createInMemoryProsthesisRepository } from "@/features/prosthesis/api/prosthesis.repository";

function renderProsthesisPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/protese"]}>
        <ProsthesisLabPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProsthesisLabPage", () => {
  beforeEach(() => {
    let step = 0;
    const repo = createInMemoryProsthesisRepository({
      users: TEST_DENTISTS,
      getPatientById: async (actor, patientId) =>
        TEST_PATIENTS.find((p) => p.id === patientId && p.clinic_id === actor.user.clinic_id) ??
        null,
      nowProvider: () => {
        step += 1;
        return new Date(Date.UTC(2026, 10, 20, 12, step, 0));
      },
    });
    mocks.activeRepo = repo;
    mocks.activePlansStore = createDemoPlansStore([], []);

    mocks.getSession.mockResolvedValue({
      user: TEST_DENTISTS[0],
      clinic: TEST_CLINIC,
      mode: "demo",
    });
    mocks.listPatients.mockResolvedValue(TEST_PATIENTS);
    mocks.listDentists.mockResolvedValue(TEST_DENTISTS);

    mocks.listOrders.mockImplementation((actor, params) => repo.listOrders(actor, params));
    mocks.getById.mockImplementation((actor, id) => repo.getById(actor, id));
    mocks.createOrder.mockImplementation((actor, input) => repo.createOrder(actor, input));
    mocks.updateOrder.mockImplementation((actor, id, input) => repo.updateOrder(actor, id, input));
    mocks.transitionStatus.mockImplementation((actor, id, nextStatus) =>
      repo.transitionStatus(actor, id, nextStatus),
    );
    mocks.archiveOrder.mockImplementation((actor, id) => repo.archiveOrder(actor, id));
  });

  it("creates an order via dialog and moves it across all 4 Kanban columns using accessible buttons", async () => {
    const user = userEvent.setup();
    renderProsthesisPage();

    expect(await screen.findByText("Nenhum pedido protético cadastrado")).toBeInTheDocument();

    // Open dialog to create new prosthetic order
    await user.click(screen.getAllByRole("button", { name: /Nova solicitação de prótese/i })[0]);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByLabelText("Paciente"));
    await user.click(await screen.findByRole("option", { name: "Mariana Figueiredo" }));

    await user.type(within(dialog).getByLabelText(/Procedimento/i), "Coroa protética em zircônia");
    await user.type(within(dialog).getByLabelText(/Tipo de prótese/i), "Coroa em Zircônia");
    await user.type(within(dialog).getByLabelText(/^Laboratório/i), "Lab Prótese Belém");
    await user.type(within(dialog).getByLabelText(/Dente \(FDI\)/i), "26");
    await user.type(within(dialog).getByLabelText(/Cor \/ Escala/i), "A2");
    await user.type(within(dialog).getByLabelText(/Custo lab/i), "420,00");

    await user.click(within(dialog).getByRole("button", { name: "Criar solicitação" }));

    // Column 1: Solicitação
    const colSolicitacao = await screen.findByTestId("kanban-column-solicitacao");
    await waitFor(() => {
      expect(within(colSolicitacao).getByText("Coroa protética em zircônia")).toBeInTheDocument();
    });
    expect(within(colSolicitacao).getByText("Lab Prótese Belém")).toBeInTheDocument();
    expect(within(colSolicitacao).getByText("Dente 26")).toBeInTheDocument();

    // Move to Column 2: Enviado ao laboratório
    await user.click(
      within(colSolicitacao).getByRole("button", {
        name: /Avançar Coroa protética em zircônia para Enviado ao laboratório/i,
      }),
    );
    const colEnviado = screen.getByTestId("kanban-column-enviado_laboratorio");
    await waitFor(() => {
      expect(within(colEnviado).getByText("Coroa protética em zircônia")).toBeInTheDocument();
    });
    expect(within(colEnviado).getByText(/Enviado:/i)).toBeInTheDocument();

    // Move to Column 3: Retornado à clínica
    await user.click(
      within(colEnviado).getByRole("button", {
        name: /Avançar Coroa protética em zircônia para Retornado à clínica/i,
      }),
    );
    const colRetornado = screen.getByTestId("kanban-column-retornado_clinica");
    await waitFor(() => {
      expect(within(colRetornado).getByText("Coroa protética em zircônia")).toBeInTheDocument();
    });
    expect(within(colRetornado).getByText(/Retornado:/i)).toBeInTheDocument();

    // Move to Column 4: Instalado
    await user.click(
      within(colRetornado).getByRole("button", {
        name: /Avançar Coroa protética em zircônia para Instalado/i,
      }),
    );
    const colInstalado = screen.getByTestId("kanban-column-instalado");
    await waitFor(() => {
      expect(within(colInstalado).getByText("Coroa protética em zircônia")).toBeInTheDocument();
    });
    expect(within(colInstalado).getByText(/Instalado:/i)).toBeInTheDocument();

    // Move back to Retornado à clínica via accessible back button
    await user.click(
      within(colInstalado).getByRole("button", {
        name: /Voltar Coroa protética em zircônia para Retornado à clínica/i,
      }),
    );
    await waitFor(() => {
      expect(within(colRetornado).getByText("Coroa protética em zircônia")).toBeInTheDocument();
    });
  });

  it("filters orders by laboratory and archives an order softly without hard deletion", async () => {
    const user = userEvent.setup();
    const actor = { user: TEST_DENTISTS[0] };
    await mocks.activeRepo!.createOrder(actor, {
      patient_id: "pat-1",
      dentist_id: TEST_DENTISTS[0].id,
      procedure_name: "Coroa zircônia Lab Alfa",
      prosthesis_type: "Coroa em Zircônia",
      laboratory_name: "Lab Alfa",
    });
    await mocks.activeRepo!.createOrder(actor, {
      patient_id: "pat-2",
      dentist_id: TEST_DENTISTS[1].id,
      procedure_name: "Placa oclusal Lab Beta",
      prosthesis_type: "Placa Miorrelaxante",
      laboratory_name: "Lab Beta",
    });

    renderProsthesisPage();

    expect(await screen.findByText("Coroa zircônia Lab Alfa")).toBeInTheDocument();
    expect(screen.getByText("Placa oclusal Lab Beta")).toBeInTheDocument();

    // Filter by laboratory select
    await user.click(screen.getByLabelText("Filtrar por laboratório"));
    await user.click(await screen.findByRole("option", { name: "Lab Beta" }));

    expect(screen.queryByText("Coroa zircônia Lab Alfa")).not.toBeInTheDocument();
    expect(screen.getByText("Placa oclusal Lab Beta")).toBeInTheDocument();

    // Archive Lab Beta order softly
    await user.click(
      screen.getByRole("button", { name: /Arquivar pedido Placa oclusal Lab Beta/i }),
    );
    const confirmDialog = await screen.findByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: "Arquivar pedido" }));

    await waitFor(() => {
      expect(screen.queryByText("Placa oclusal Lab Beta")).not.toBeInTheDocument();
    });

    // Show archived toggle reveals soft-deleted order
    await user.click(screen.getByLabelText("Mostrar arquivados"));
    expect(await screen.findByText("Placa oclusal Lab Beta")).toBeInTheDocument();
    expect(screen.getByText("Arquivado")).toBeInTheDocument();
  });

  it("generates a prosthetic order in 1 click from an approved plan item with triggers_prosthesis_lab=true", async () => {
    const user = userEvent.setup();

    const approvedPlan: TreatmentPlan = {
      id: "plan-approved-1",
      clinic_id: TEST_CLINIC.id,
      patient_id: "pat-1",
      dentist_id: TEST_DENTISTS[0].id,
      created_by: TEST_DENTISTS[0].id,
      title: "Reabilitação Posterior",
      status: "aprovado",
      subtotal_cents: toCents(135000),
      discount_cents: toCents(0),
      total_cents: toCents(135000),
      approved_at: "2026-11-20T12:00:00.000Z",
      created_at: "2026-11-19T12:00:00.000Z",
      updated_at: "2026-11-20T12:00:00.000Z",
    };

    const labItem: TreatmentItem = {
      id: "item-lab-1",
      clinic_id: TEST_CLINIC.id,
      treatment_plan_id: approvedPlan.id,
      procedure_code: "PROT-COR",
      procedure_name: "Coroa protética sobre dente/implante",
      tooth_fdi: "16" as ToothFDI,
      faces: [],
      quantity: 1,
      unit_price_cents: toCents(135000),
      unit_cost_cents: toCents(42000),
      triggers_prosthesis_lab: true,
      status: "planejado",
      created_at: "2026-11-19T12:00:00.000Z",
    };

    mocks.activePlansStore = createDemoPlansStore([approvedPlan], [labItem]);

    renderProsthesisPage();

    expect(await screen.findByText(/Sugestões de planos aprovados \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("Coroa protética sobre dente/implante")).toBeInTheDocument();

    // 1-click generation
    await user.click(screen.getByRole("button", { name: /Gerar pedido/i }));

    const colSolicitacao = await screen.findByTestId("kanban-column-solicitacao");
    await waitFor(() => {
      expect(
        within(colSolicitacao).getByText("Coroa protética sobre dente/implante"),
      ).toBeInTheDocument();
    });

    // Suggestion disappears once order is linked
    await waitFor(() => {
      expect(screen.queryByText(/Sugestões de planos aprovados/i)).not.toBeInTheDocument();
    });
  });
});
