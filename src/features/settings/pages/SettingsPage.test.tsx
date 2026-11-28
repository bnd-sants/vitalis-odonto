import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Chair, Clinic, User } from "@/shared/types/domain";
import { createDemoCatalogStore } from "@/shared/api/demo-catalog-store";
import { createDemoClinicConfigStore } from "@/shared/api/demo-clinic-config-store";
import { createDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import {
  createInMemorySettingsRepository,
  type SettingsRepository,
} from "@/features/settings/api/settings.repository";
import { SettingsPage } from "@/features/settings/pages/SettingsPage";

const FIXED_NOW_ISO = "2026-11-27T14:00:00.000Z";

const CLINIC: Clinic = {
  id: "clinic-test",
  name: "Vitalis Odonto Teste",
  timezone: "America/Sao_Paulo",
  created_at: FIXED_NOW_ISO,
};

const GESTOR_USER: User = {
  id: "user-gestor",
  clinic_id: CLINIC.id,
  auth_id: "auth-gestor",
  full_name: "Rafael Gestor",
  email: "rafael@vitalis.test",
  roles: ["gestor"],
  active: true,
  created_at: FIXED_NOW_ISO,
  updated_at: FIXED_NOW_ISO,
};

const RECEPTIONIST_USER: User = {
  id: "user-rec",
  clinic_id: CLINIC.id,
  auth_id: "auth-rec",
  full_name: "Ana Recepção",
  email: "ana@vitalis.test",
  roles: ["recepcionista"],
  active: true,
  created_at: FIXED_NOW_ISO,
  updated_at: FIXED_NOW_ISO,
};

const INITIAL_CHAIRS: Chair[] = [
  {
    id: "chair-1",
    clinic_id: CLINIC.id,
    name: "Consultório 1",
    active: true,
    created_at: FIXED_NOW_ISO,
    updated_at: FIXED_NOW_ISO,
  },
  {
    id: "chair-2",
    clinic_id: CLINIC.id,
    name: "Consultório 2",
    active: true,
    created_at: FIXED_NOW_ISO,
    updated_at: FIXED_NOW_ISO,
  },
];

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  repo: null as SettingsRepository | null,
}));

vi.mock("@/features/auth/api/auth.repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/auth/api/auth.repository")>();
  return {
    ...actual,
    authRepository: {
      ...actual.authRepository,
      getSession: () => mocks.getSession(),
    },
  };
});

vi.mock("@/features/settings/api/settings.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/settings/api/settings.repository")>();
  return {
    ...actual,
    settingsRepository: {
      listUsers: (actor: Parameters<SettingsRepository["listUsers"]>[0]) =>
        mocks.repo!.listUsers(actor),
      createUser: (
        actor: Parameters<SettingsRepository["createUser"]>[0],
        input: Parameters<SettingsRepository["createUser"]>[1],
      ) => mocks.repo!.createUser(actor, input),
      updateUser: (
        actor: Parameters<SettingsRepository["updateUser"]>[0],
        userId: string,
        input: Parameters<SettingsRepository["updateUser"]>[2],
      ) => mocks.repo!.updateUser(actor, userId, input),
      listChairs: (actor: Parameters<SettingsRepository["listChairs"]>[0]) =>
        mocks.repo!.listChairs(actor),
      createChair: (
        actor: Parameters<SettingsRepository["createChair"]>[0],
        input: Parameters<SettingsRepository["createChair"]>[1],
      ) => mocks.repo!.createChair(actor, input),
      updateChair: (
        actor: Parameters<SettingsRepository["updateChair"]>[0],
        chairId: string,
        input: Parameters<SettingsRepository["updateChair"]>[2],
      ) => mocks.repo!.updateChair(actor, chairId, input),
      listCatalogProcedures: (
        actor: Parameters<SettingsRepository["listCatalogProcedures"]>[0],
        options?: Parameters<SettingsRepository["listCatalogProcedures"]>[1],
      ) => mocks.repo!.listCatalogProcedures(actor, options),
      createCatalogProcedure: (
        actor: Parameters<SettingsRepository["createCatalogProcedure"]>[0],
        input: Parameters<SettingsRepository["createCatalogProcedure"]>[1],
      ) => mocks.repo!.createCatalogProcedure(actor, input),
      updateCatalogProcedure: (
        actor: Parameters<SettingsRepository["updateCatalogProcedure"]>[0],
        procedureId: string,
        input: Parameters<SettingsRepository["updateCatalogProcedure"]>[2],
      ) => mocks.repo!.updateCatalogProcedure(actor, procedureId, input),
      getFinancePolicy: (actor: Parameters<SettingsRepository["getFinancePolicy"]>[0]) =>
        mocks.repo!.getFinancePolicy(actor),
      updateFinancePolicy: (
        actor: Parameters<SettingsRepository["updateFinancePolicy"]>[0],
        input: Parameters<SettingsRepository["updateFinancePolicy"]>[1],
      ) => mocks.repo!.updateFinancePolicy(actor, input),
    } satisfies SettingsRepository,
  };
});

function renderSettingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  }

  return render(<SettingsPage />, { wrapper: Wrapper });
}

describe("SettingsPage (P1-08)", () => {
  beforeEach(() => {
    const store = createDemoDirectoryStore([GESTOR_USER, RECEPTIONIST_USER], INITIAL_CHAIRS);
    const catalogStore = createDemoCatalogStore();
    const clinicConfigStore = createDemoClinicConfigStore();
    mocks.repo = createInMemorySettingsRepository({
      directoryStore: store,
      catalogStore,
      clinicConfigStore,
      nowProvider: () => new Date(FIXED_NOW_ISO),
    });
    mocks.getSession.mockResolvedValue({
      clinic: CLINIC,
      user: GESTOR_USER,
      mode: "demo",
    });
  });

  it("bloqueia acesso na UI quando o usuário não possui perfil Gestor", async () => {
    mocks.getSession.mockResolvedValue({
      clinic: CLINIC,
      user: RECEPTIONIST_USER,
      mode: "demo",
    });
    renderSettingsPage();

    expect(await screen.findByText(/Acesso restrito ao Gestor/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nova cadeira/i })).not.toBeInTheDocument();
  });

  it("permite criar, editar e desativar cadeiras sem hard delete", async () => {
    const user = userEvent.setup();
    renderSettingsPage();

    expect(await screen.findByText("Consultório 1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Nova cadeira/i }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Nome da cadeira/i), "Consultório 3");
    await user.click(within(dialog).getByRole("button", { name: /Salvar cadeira/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText("Consultório 3")).toBeInTheDocument();

    // Desativar uma cadeira mantém registro visível como inativo
    await user.click(screen.getByRole("button", { name: "Desativar Consultório 2" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Reativar Consultório 2" })).toBeInTheDocument();
    });
    expect(screen.getByText("Consultório 2")).toBeInTheDocument();
  });

  it("exige CRO ao cadastrar dentista e permite criar e editar membro da equipe", async () => {
    const user = userEvent.setup();
    renderSettingsPage();

    expect(await screen.findByText("Rafael Gestor")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Novo membro/i }));
    const dialog = await screen.findByRole("dialog");

    await user.type(within(dialog).getByLabelText(/Nome completo/i), "Dra. Beatriz Lima");
    await user.type(within(dialog).getByLabelText(/E-mail/i), "beatriz@vitalis.test");

    // Desmarcar Recepcionista e marcar Dentista
    await user.click(within(dialog).getByLabelText("Recepcionista"));
    await user.click(within(dialog).getByLabelText("Dentista"));

    // Submeter sem CRO exibe validação
    await user.click(within(dialog).getByRole("button", { name: /Salvar usuário/i }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/CRO é obrigatório/i);

    await user.type(within(dialog).getByLabelText(/^CRO$/i), "CRO-PA 5510");
    await user.click(within(dialog).getByRole("button", { name: /Salvar usuário/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText("Dra. Beatriz Lima")).toBeInTheDocument();
    expect(screen.getByText(/CRO-PA 5510/i)).toBeInTheDocument();

    // Editar membro existente
    await user.click(screen.getByRole("button", { name: "Editar Dra. Beatriz Lima" }));
    const editDialog = await screen.findByRole("dialog");
    const nameInput = within(editDialog).getByLabelText(/Nome completo/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Dra. Beatriz Lima Atualizada");
    await user.click(within(editDialog).getByRole("button", { name: /Salvar usuário/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText("Dra. Beatriz Lima Atualizada")).toBeInTheDocument();
  });

  it("permite configurar tempo de higienização (turnover) da cadeira e preserva ao desativar", async () => {
    const user = userEvent.setup();
    renderSettingsPage();

    expect(await screen.findByText("Consultório 1")).toBeInTheDocument();

    // Editar Consultório 1 para 15 min de higienização
    await user.click(screen.getByRole("button", { name: "Editar Consultório 1" }));
    const editDialog = await screen.findByRole("dialog");
    const turnoverTrigger = within(editDialog).getByRole("combobox", {
      name: /Tempo de higienização/i,
    });
    await user.click(turnoverTrigger);
    await user.click(await screen.findByRole("option", { name: "15 min" }));
    await user.click(within(editDialog).getByRole("button", { name: /Salvar cadeira/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText("Higienização: 15 min")).toBeInTheDocument();

    // Desativar e reativar preserva turnover configurado
    await user.click(screen.getByRole("button", { name: "Desativar Consultório 1" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Reativar Consultório 1" })).toBeInTheDocument();
    });
    expect(screen.getByText("Higienização: 15 min")).toBeInTheDocument();
  });

  it("permite configurar comissão de dentista, editar catálogo de procedimentos e salvar política financeira", async () => {
    const user = userEvent.setup();
    renderSettingsPage();

    expect(await screen.findByText("Rafael Gestor")).toBeInTheDocument();

    // Criar dentista com comissão de 40%
    await user.click(screen.getByRole("button", { name: /Novo membro/i }));
    const userDialog = await screen.findByRole("dialog");
    await user.type(within(userDialog).getByLabelText(/Nome completo/i), "Dr. Henrique Alves");
    await user.type(within(userDialog).getByLabelText(/E-mail/i), "henrique@vitalis.test");
    await user.click(within(userDialog).getByLabelText("Recepcionista"));
    await user.click(within(userDialog).getByLabelText("Dentista"));
    await user.type(within(userDialog).getByLabelText(/^CRO$/i), "CRO-PA 7701");
    const commissionInput = within(userDialog).getByLabelText(/Comissão padrão \(%\)/i);
    await user.clear(commissionInput);
    await user.type(commissionInput, "40");
    await user.click(within(userDialog).getByRole("button", { name: /Salvar usuário/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/Comissão: 40%/i)).toBeInTheDocument();

    // Aba Catálogo de Procedimentos: criar e desativar sem hard delete
    await user.click(screen.getByRole("tab", { name: /Catálogo de Procedimentos/i }));
    expect(await screen.findByText("REST-RES")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Novo procedimento/i }));
    const procDialog = await screen.findByRole("dialog");
    await user.type(within(procDialog).getByLabelText(/^Código$/i), "ORTO-MNT");
    await user.type(
      within(procDialog).getByLabelText(/Nome do procedimento/i),
      "Manutenção de aparelho",
    );
    await user.type(within(procDialog).getByLabelText(/Preço padrão \(R\$\)/i), "190,00");
    const costInput = within(procDialog).getByLabelText(/Custo op\.\s*\/lab \(R\$\)/i);
    await user.clear(costInput);
    await user.type(costInput, "25,00");
    await user.click(within(procDialog).getByRole("button", { name: /Salvar procedimento/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText("ORTO-MNT")).toBeInTheDocument();
    expect(screen.getByText("Manutenção de aparelho")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Desativar Manutenção de aparelho" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Reativar Manutenção de aparelho" }),
      ).toBeInTheDocument();
    });

    // Aba Política Financeira & Taxas
    await user.click(screen.getByRole("tab", { name: /Política Financeira & Taxas/i }));
    const discountInput = await screen.findByLabelText(/Teto de desconto/i);
    await user.clear(discountInput);
    await user.type(discountInput, "15");

    const cardMdrInput = screen.getByLabelText(/Taxa MDR Cartão/i);
    await user.clear(cardMdrInput);
    await user.type(cardMdrInput, "4,2");

    await user.click(screen.getByRole("button", { name: /Salvar política financeira/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(/15%.*4,2%/i);
  });
});
