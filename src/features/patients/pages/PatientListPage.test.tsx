import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Appointment, Clinic, Patient, User } from "@/shared/types/domain";
import { addMonthsToLocalDate, getTodayLocalDate, parseLocalDateParts } from "@/shared/lib/date";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { PatientsRepository } from "@/features/patients/api/patients.repository";
import type { ScheduleRepository } from "@/features/schedule/api/schedule.repository";
import type { AnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";
import { createInMemoryPatientsRepository } from "@/features/patients/api/patients.repository";
import { deriveClinicalAlerts } from "@/features/clinical";
import { AppLayout } from "@/app/layouts/AppLayout";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PatientListPage } from "@/features/patients/pages/PatientListPage";
import { PatientOverviewPage } from "@/features/patients/pages/PatientOverviewPage";

const CLINIC: Clinic = {
  id: "clinic-test",
  name: "Vitalis Odonto Teste",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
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

const GESTOR: User = {
  id: "gest-1",
  clinic_id: CLINIC.id,
  auth_id: "auth-g1",
  full_name: "Marcos Gestor",
  email: "marcos@vitalis.test",
  roles: ["gestor"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  listPatients: vi.fn<PatientsRepository["list"]>(),
  getPatientById: vi.fn<PatientsRepository["getById"]>(),
  createPatient: vi.fn<PatientsRepository["create"]>(),
  updatePatient: vi.fn<PatientsRepository["update"]>(),
  listAppointments: vi.fn<ScheduleRepository["listAppointments"]>(),
  getAlertSummary: vi.fn<AnamnesisRepository["getAlertSummary"]>(),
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
      list: mocks.listPatients,
      getById: mocks.getPatientById,
      create: mocks.createPatient,
      update: mocks.updatePatient,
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
      listAppointments: mocks.listAppointments,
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

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="current-location">{`${location.pathname}${location.search}`}</div>;
}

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
        <Route path="/" element={<AppLayout />}>
          <Route path="pacientes" element={<PatientListPage />} />
          <Route path="pacientes/:patientId" element={<PatientLayout />}>
            <Route index element={<PatientOverviewPage />} />
            <Route path="dados" element={<PatientOverviewPage />} />
          </Route>
          <Route path="agenda" element={<LocationProbe />} />
          <Route path="financeiro" element={<LocationProbe />} />
          <Route path="configuracoes" element={<LocationProbe />} />
        </Route>
      </Routes>,
      { wrapper: Wrapper },
    ),
  };
}

describe("PatientListPage, Patient 360° e Busca Global Ctrl+K", () => {
  const today = getTodayLocalDate();
  const todayParts = parseLocalDateParts(today)!;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const adultBirthdayToday = `${todayParts.year - 28}-${pad2(todayParts.month)}-${pad2(todayParts.day)}`;
  const minorBirthdayThisMonth = `${todayParts.year - 12}-${pad2(todayParts.month)}-${pad2(todayParts.day)}`;
  const otherMonthDate = addMonthsToLocalDate(today, -3);
  const otherMonthParts = parseLocalDateParts(otherMonthDate)!;
  const nonBirthdayDate = `${todayParts.year - 32}-${pad2(otherMonthParts.month)}-${pad2(otherMonthParts.day)}`;
  const overdueRecallDate = addMonthsToLocalDate(today, -1);
  const sevenMonthsAgoIso = `${addMonthsToLocalDate(today, -7)}T14:00:00.000Z`;
  const nextMonthIso = `${addMonthsToLocalDate(today, 1)}T14:00:00.000Z`;

  let initialPatients: Patient[];
  let initialAppointments: Appointment[];

  beforeEach(() => {
    initialPatients = [
      {
        id: "pat-ortho",
        clinic_id: CLINIC.id,
        created_by: RECEPTIONIST.id,
        full_name: "Mariana Figueiredo Nunes",
        cpf: "52998224725",
        birth_date: adultBirthdayToday,
        phone_e164: "+5591988881111",
        tags: ["ortodontia", "prioridade"],
        quick_notes: "Prefere consultas no período da manhã",
        referral_source: "Indicação",
        next_recall_date: overdueRecallDate,
        active: true,
        created_at: "2025-02-01T12:00:00.000Z",
        updated_at: "2025-02-01T12:00:00.000Z",
      },
      {
        id: "pat-minor",
        clinic_id: CLINIC.id,
        created_by: RECEPTIONIST.id,
        full_name: "Pedro Henrique Matos",
        birth_date: minorBirthdayThisMonth,
        phone_e164: "+5591911112222",
        guardian: {
          full_name: "Fernanda Matos",
          relationship: "Mãe",
          phone_e164: "+5591999990000",
        },
        tags: ["retorno"],
        active: true,
        created_at: "2025-02-01T12:00:00.000Z",
        updated_at: "2025-02-01T12:00:00.000Z",
      },
      {
        id: "pat-booked",
        clinic_id: CLINIC.id,
        created_by: RECEPTIONIST.id,
        full_name: "Lucas Já Agendado",
        birth_date: nonBirthdayDate,
        phone_e164: "+5591977776666",
        next_recall_date: overdueRecallDate,
        active: true,
        created_at: "2025-02-01T12:00:00.000Z",
        updated_at: "2025-02-01T12:00:00.000Z",
      },
    ];

    initialAppointments = [
      // Pedro teve última consulta há 7 meses sem nova consulta -> entra em Retornos Pendentes
      {
        id: "apt-pedro-old",
        clinic_id: CLINIC.id,
        created_by: RECEPTIONIST.id,
        patient_id: "pat-minor",
        dentist_id: DENTIST.id,
        chair_id: "chair-1",
        starts_at: sevenMonthsAgoIso,
        ends_at: sevenMonthsAgoIso,
        status: "concluido",
        created_at: sevenMonthsAgoIso,
        updated_at: sevenMonthsAgoIso,
      },
      // Lucas tem consulta ocupante futura -> NÃO deve entrar em Retornos Pendentes
      {
        id: "apt-lucas-future",
        clinic_id: CLINIC.id,
        created_by: RECEPTIONIST.id,
        patient_id: "pat-booked",
        dentist_id: DENTIST.id,
        chair_id: "chair-1",
        starts_at: nextMonthIso,
        ends_at: nextMonthIso,
        status: "confirmado",
        created_at: today + "T12:00:00.000Z",
        updated_at: today + "T12:00:00.000Z",
      },
    ];

    const repo = createInMemoryPatientsRepository(initialPatients);

    mocks.getSession.mockResolvedValue({ user: RECEPTIONIST, clinic: CLINIC, mode: "demo" });
    mocks.listPatients.mockImplementation((actor, params) => repo.list(actor, params));
    mocks.getPatientById.mockImplementation((actor, id) => repo.getById(actor, id));
    mocks.createPatient.mockImplementation((actor, input) => repo.create(actor, input));
    mocks.updatePatient.mockImplementation((actor, id, input) => repo.update(actor, id, input));
    mocks.listAppointments.mockResolvedValue(initialAppointments);
    mocks.getAlertSummary.mockResolvedValue(deriveClinicalAlerts(null));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exibe etiquetas na tabela, filtra por etiqueta e renderiza abas Aniversariantes e Retornos Pendentes", async () => {
    const user = userEvent.setup();
    renderApp(["/pacientes"]);

    // Tabela inicial exibe badges de etiquetas
    expect(await screen.findByText("Mariana Figueiredo Nunes")).toBeInTheDocument();
    expect(screen.getByText("Ortodontia")).toBeInTheDocument();
    expect(screen.getByText("Prioridade")).toBeInTheDocument();

    // Filtrar por etiqueta "Ortodontia"
    await user.click(screen.getByRole("combobox", { name: "Filtrar por etiqueta" }));
    await user.click(await screen.findByRole("option", { name: "Ortodontia" }));

    await waitFor(() => {
      expect(screen.queryByText("Pedro Henrique Matos")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Mariana Figueiredo Nunes")).toBeInTheDocument();

    // Aba Aniversariantes do Mês: contador 2 (Mariana + Pedro) e wa.me do responsável para Pedro
    const birthdaysTab = screen.getByRole("tab", { name: /Aniversariantes do Mês/i });
    expect(birthdaysTab).toHaveTextContent("2");
    await user.click(birthdaysTab);

    const birthdaysList = await screen.findByRole("list", { name: "Aniversariantes do mês" });
    expect(within(birthdaysList).getByText("Mariana Figueiredo Nunes")).toBeInTheDocument();
    expect(within(birthdaysList).getByText("Pedro Henrique Matos")).toBeInTheDocument();
    expect(within(birthdaysList).getAllByText("Aniversário hoje!")).toHaveLength(2);

    const birthdayWaLinks = within(birthdaysList).getAllByRole("link", {
      name: /Enviar parabéns \(WhatsApp\)/i,
    });
    const pedroWaLink = birthdayWaLinks.find((link) =>
      link.getAttribute("href")?.startsWith("https://wa.me/5591999990000?text="),
    );
    expect(pedroWaLink).toBeDefined();

    // Aba Retornos Pendentes: contador 2 (Mariana por next_recall_date + Pedro por >=6m; Lucas excluído)
    const recallsTab = screen.getByRole("tab", { name: /Retornos Pendentes/i });
    expect(recallsTab).toHaveTextContent("2");
    await user.click(recallsTab);

    const recallsList = await screen.findByRole("list", { name: "Retornos pendentes" });
    expect(within(recallsList).getByText("Mariana Figueiredo Nunes")).toBeInTheDocument();
    expect(within(recallsList).getByText("Pedro Henrique Matos")).toBeInTheDocument();
    expect(within(recallsList).queryByText("Lucas Já Agendado")).not.toBeInTheDocument();

    const scheduleReturnLinks = within(recallsList).getAllByRole("link", {
      name: "Agendar retorno",
    });
    const marianaScheduleHref = scheduleReturnLinks
      .map((l) => l.getAttribute("href"))
      .find((href) => href?.includes("patientId=pat-ortho"));
    expect(marianaScheduleHref).toBe(
      `/agenda?novo=1&patientId=pat-ortho&reason=${encodeURIComponent("Retorno periódico")}`,
    );
  });

  it("permite editar rapidamente etiquetas operacionais e bloco de notas na ficha 360° do paciente", async () => {
    const user = userEvent.setup();
    renderApp(["/pacientes/pat-ortho/dados"]);

    expect(await screen.findByText("Indicação")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Prefere consultas no período da manhã")).toBeInTheDocument();

    const saveBtn = screen.getByRole("button", { name: "Salvar notas e etiquetas" });
    expect(saveBtn).toBeDisabled();

    // Adicionar etiqueta "Implante / Prótese" e atualizar bloco de notas
    const implantTagBtn = screen.getByRole("button", { name: "Implante / Prótese" });
    expect(implantTagBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(implantTagBtn);
    expect(implantTagBtn).toHaveAttribute("aria-pressed", "true");

    const notesInput = screen.getByLabelText("Bloco de notas rápido");
    await user.clear(notesInput);
    await user.type(notesInput, "Confirmar por WhatsApp com 24h de antecedência");

    expect(saveBtn).toBeEnabled();
    await user.click(saveBtn);

    await waitFor(() => {
      expect(mocks.updatePatient).toHaveBeenCalledTimes(1);
    });

    // Header do PatientLayout passa a exibir a nova etiqueta salva
    await waitFor(() => {
      const headerTags = screen.getByLabelText("Etiquetas operacionais");
      expect(within(headerTags).getByText("Implante / Prótese")).toBeInTheDocument();
    });
  });

  it("abre busca global via Ctrl+K, respeita RBAC nos atalhos e busca por CPF/responsável", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderApp(["/pacientes"]);

    expect(await screen.findByText("Mariana Figueiredo Nunes")).toBeInTheDocument();

    // Abrir via Ctrl+K como Recepcionista (vê Financeiro, NÃO vê Configurações)
    await user.keyboard("{Control>}k{/Control}");

    const dialog = await screen.findByRole("dialog");
    const searchInput = within(dialog).getByRole("combobox");
    expect(within(dialog).getByText("Ir para Financeiro")).toBeInTheDocument();
    expect(within(dialog).queryByText("Ir para Configurações")).not.toBeInTheDocument();

    // Buscar pelo nome da responsável "Fernanda" encontra o paciente menor Pedro
    await user.type(searchInput, "Fernanda");
    const pedroOption = await within(dialog).findByText("Pedro Henrique Matos");
    expect(pedroOption).toBeInTheDocument();

    // Limpar e buscar por CPF formatado da Mariana
    await user.clear(searchInput);
    await user.type(searchInput, "529.982");
    const marianaOption = await within(dialog).findByText("Mariana Figueiredo Nunes");
    expect(marianaOption).toBeInTheDocument();

    // Selecionar Mariana navega para a ficha dela
    await user.click(marianaOption);
    await waitFor(() => {
      expect(
        screen.getByText("Etiquetas Operacionais & Bloco de Notas Rápido"),
      ).toBeInTheDocument();
    });

    // Alternar para Dentista: NÃO deve ver Financeiro nem Configurações no Ctrl+K
    mocks.getSession.mockResolvedValue({ user: DENTIST, clinic: CLINIC, mode: "demo" });
    await queryClient.invalidateQueries();

    await user.keyboard("{Control>}k{/Control}");
    const dentistDialog = await screen.findByRole("dialog");
    expect(within(dentistDialog).queryByText("Ir para Financeiro")).not.toBeInTheDocument();
    expect(within(dentistDialog).queryByText("Ir para Configurações")).not.toBeInTheDocument();

    // Fechar e alternar para Gestor: deve ver Financeiro E Configurações
    await user.keyboard("{Escape}");
    mocks.getSession.mockResolvedValue({ user: GESTOR, clinic: CLINIC, mode: "demo" });
    await queryClient.invalidateQueries();

    await user.click(screen.getByRole("button", { name: "Abrir busca global (Ctrl+K)" }));
    const gestorDialog = await screen.findByRole("dialog");
    expect(within(gestorDialog).getByText("Ir para Financeiro")).toBeInTheDocument();
    expect(within(gestorDialog).getByText("Ir para Configurações")).toBeInTheDocument();
  });
});
