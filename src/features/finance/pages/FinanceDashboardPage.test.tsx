import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Clinic, Patient, Transaction, User } from "@/shared/types/domain";
import { addMonthsToLocalDate, getTodayLocalDate } from "@/shared/lib/date";
import { toCents } from "@/shared/lib/money";
import { createDemoTransactionsStore } from "@/shared/api/demo-transactions-store";
import { createInMemoryFinanceRepository } from "@/features/finance/api/finance.repository";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  listPatients: vi.fn(),
  listTransactions: vi.fn(),
  createManualTransaction: vi.fn(),
  settleTransaction: vi.fn(),
  cancelTransaction: vi.fn(),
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

vi.mock("@/features/finance/api/finance.repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/finance/api/finance.repository")>();
  return {
    ...actual,
    financeRepository: {
      listTransactions: mocks.listTransactions,
      createManualTransaction: mocks.createManualTransaction,
      settleTransaction: mocks.settleTransaction,
      cancelTransaction: mocks.cancelTransaction,
    },
  };
});

import { FinanceDashboardPage } from "@/features/finance/pages/FinanceDashboardPage";

const CLINIC: Clinic = {
  id: "clinic-fin",
  name: "Vitalis Odonto Finance",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

const RECEPTIONIST: User = {
  id: "rec-fin-1",
  clinic_id: CLINIC.id,
  auth_id: "auth-r1",
  full_name: "Ana Recepção",
  email: "ana@vitalis.test",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const GESTOR: User = {
  id: "gest-fin-1",
  clinic_id: CLINIC.id,
  auth_id: "auth-g1",
  full_name: "Marcos Gestor",
  email: "marcos@vitalis.test",
  roles: ["gestor"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const PATIENT: Patient = {
  id: "pat-fin-1",
  clinic_id: CLINIC.id,
  created_by: RECEPTIONIST.id,
  full_name: "Mariana Figueiredo Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-02-01T12:00:00.000Z",
  updated_at: "2026-02-01T12:00:00.000Z",
};

function renderFinancePage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );

  return {
    queryClient,
    ...render(<FinanceDashboardPage />, { wrapper: Wrapper }),
  };
}

describe("FinanceDashboardPage — testes comportamentais DOM", () => {
  let today: ReturnType<typeof getTodayLocalDate>;

  beforeEach(() => {
    today = getTodayLocalDate();
    const overdueDate = addMonthsToLocalDate(today, -1);
    const futureDate = addMonthsToLocalDate(today, 1);
    const todayPaidAt = `${today}T15:00:00.000Z`;

    const initialTxs: Transaction[] = [
      {
        id: "tx-paid-init",
        clinic_id: CLINIC.id,
        patient_id: PATIENT.id,
        created_by: RECEPTIONIST.id,
        kind: "receita",
        status: "pago",
        description: "Avaliação inicial",
        category: "Consulta avulsa",
        amount_cents: toCents(15000),
        due_date: today,
        paid_at: todayPaidAt,
        payment_method: "dinheiro",
        created_at: todayPaidAt,
        updated_at: todayPaidAt,
      },
      {
        id: "tx-pending-overdue",
        clinic_id: CLINIC.id,
        patient_id: PATIENT.id,
        treatment_plan_id: "plan-1",
        created_by: RECEPTIONIST.id,
        kind: "receita",
        status: "pendente",
        description: "Parcela 1/2 — Restauração",
        category: "Tratamento odontológico",
        amount_cents: toCents(10000),
        due_date: overdueDate,
        installment_no: 1,
        installment_count: 2,
        created_at: "2026-02-01T12:00:00.000Z",
        updated_at: "2026-02-01T12:00:00.000Z",
      },
      {
        id: "tx-pending-future",
        clinic_id: CLINIC.id,
        patient_id: PATIENT.id,
        treatment_plan_id: "plan-1",
        created_by: RECEPTIONIST.id,
        kind: "receita",
        status: "pendente",
        description: "Parcela 2/2 — Restauração",
        category: "Tratamento odontológico",
        amount_cents: toCents(10000),
        due_date: futureDate,
        installment_no: 2,
        installment_count: 2,
        created_at: "2026-02-01T12:00:00.000Z",
        updated_at: "2026-02-01T12:00:00.000Z",
      },
    ];

    const store = createDemoTransactionsStore(initialTxs);
    const repo = createInMemoryFinanceRepository({
      transactionsStore: store,
      getPatientById: async (actor, id) =>
        actor.user.clinic_id === CLINIC.id && id === PATIENT.id ? PATIENT : null,
      nowProvider: () => new Date(`${today}T16:00:00.000Z`),
    });

    mocks.getSession.mockResolvedValue({ user: RECEPTIONIST, clinic: CLINIC, mode: "demo" });
    mocks.listPatients.mockResolvedValue([PATIENT]);
    mocks.listTransactions.mockImplementation((actor) => repo.listTransactions(actor));
    mocks.createManualTransaction.mockImplementation((actor, input) =>
      repo.createManualTransaction(actor, input),
    );
    mocks.settleTransaction.mockImplementation((actor, id, input) =>
      repo.settleTransaction(actor, id, input),
    );
    mocks.cancelTransaction.mockImplementation((actor, id, input) =>
      repo.cancelTransaction(actor, id, input),
    );
  });

  it("não inclui pendente no caixa, filtra atrasados, exige confirmação PIX na baixa e lança despesa manual", async () => {
    const user = userEvent.setup();
    renderFinancePage();

    const summarySection = await screen.findByRole("region", { name: "Resumo financeiro" });
    expect(await screen.findByText("Parcela 1/2 — Restauração")).toBeInTheDocument();
    // Caixa realizado inicial: R$ 150,00 (pendentes de R$ 200,00 não entram no caixa)
    expect(within(summarySection).getAllByText(/R\$\s*150,00/)).toHaveLength(2);
    expect(within(summarySection).getByText(/R\$\s*200,00/)).toBeInTheDocument();

    // Recepção não vê ação de cancelar registro financeiro
    expect(screen.queryByRole("button", { name: /Cancelar Parcela/i })).not.toBeInTheDocument();

    // Filtrar por "Em atraso"
    await user.click(screen.getByRole("combobox", { name: "Situação do vencimento" }));
    await user.click(screen.getByRole("option", { name: "Em atraso" }));

    expect(screen.getByText("Parcela 1/2 — Restauração")).toBeInTheDocument();
    expect(screen.queryByText("Parcela 2/2 — Restauração")).not.toBeInTheDocument();

    // Baixa integral via PIX exige confirmação externa
    await user.click(
      screen.getByRole("button", { name: "Dar baixa em Parcela 1/2 — Restauração" }),
    );
    const settleDialog = await screen.findByRole("dialog", { name: "Confirmar baixa integral" });

    await user.click(
      within(settleDialog).getByRole("button", { name: "Confirmar baixa integral" }),
    );
    expect(
      within(settleDialog).getByText(/PIX e cartão exigem confirmação externa/i),
    ).toBeInTheDocument();

    await user.click(within(settleDialog).getByRole("checkbox"));
    await user.click(
      within(settleDialog).getByRole("button", { name: "Confirmar baixa integral" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Agora caixa realizado subiu para R$ 250,00 (150 + 100) e a receber caiu para R$ 100,00
    await waitFor(() => {
      expect(within(summarySection).getAllByText(/R\$\s*250,00/)).toHaveLength(2);
      expect(within(summarySection).getByText(/R\$\s*100,00/)).toBeInTheDocument();
    });

    // Lançar saída manual paga em dinheiro (R$ 40,00)
    await user.click(screen.getByRole("button", { name: "Novo lançamento manual" }));
    const manualDialog = await screen.findByRole("dialog", { name: "Novo lançamento manual" });

    await user.type(within(manualDialog).getByLabelText("Descrição"), "Compra de luvas nitrílicas");
    await user.type(within(manualDialog).getByLabelText("Valor (R$)"), "40,00");
    await user.click(within(manualDialog).getByRole("checkbox"));
    await user.click(within(manualDialog).getByRole("combobox", { name: "Meio de pagamento" }));
    await user.click(screen.getByRole("option", { name: "Dinheiro" }));
    await user.click(within(manualDialog).getByRole("button", { name: "Salvar lançamento" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Validar saldo líquido no fluxo de caixa diário (250 - 40 = R$ 210,00)
    await user.click(screen.getByRole("tab", { name: /Fluxo de caixa/i }));
    const dailySummaryRegion = await screen.findByRole("region", {
      name: "Resumo diário por data de pagamento",
    });
    expect(within(dailySummaryRegion).getAllByText(/R\$\s*210,00/)).toHaveLength(2);
    expect(screen.getByText("Compra de luvas nitrílicas")).toBeInTheDocument();
  });

  it("permite ao Gestor cancelar lançamento com motivo preservando trilha de auditoria", async () => {
    mocks.getSession.mockResolvedValue({ user: GESTOR, clinic: CLINIC, mode: "demo" });
    const user = userEvent.setup();
    renderFinancePage();

    const cancelBtn = await screen.findByRole("button", {
      name: "Cancelar Parcela 1/2 — Restauração",
    });
    await user.click(cancelBtn);

    const cancelDialog = await screen.findByRole("dialog", {
      name: "Cancelar lançamento financeiro",
    });
    await user.type(
      within(cancelDialog).getByLabelText("Motivo do cancelamento"),
      "Parcela substituída por novo acordo",
    );
    await user.click(within(cancelDialog).getByRole("button", { name: "Confirmar cancelamento" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // A aba de auditoria preserva o registro cancelado com motivo
    await user.click(screen.getByRole("tab", { name: /Cancelados \/ Auditoria/i }));
    expect(await screen.findByText("Parcela substituída por novo acordo")).toBeInTheDocument();
    expect(screen.getByText("Parcela 1/2 — Restauração")).toBeInTheDocument();
  });
});
