import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Appointment, Chair, Clinic, Patient, User } from "@/shared/types/domain";
import { ConflictError } from "@/shared/api/client";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type {
  ScheduleActor,
  ScheduleRepository,
} from "@/features/schedule/api/schedule.repository";
import { localDateTimeToUtcIso } from "@/features/schedule/lib/schedule-time";
import { SchedulePage } from "@/features/schedule/pages/SchedulePage";

const TEST_DATE = "2026-11-23" as const;
const FIXED_NOW_ISO = localDateTimeToUtcIso(TEST_DATE, "12:00");
const FIXED_NOW = () => new Date(FIXED_NOW_ISO);

const TEST_CLINIC: Clinic = {
  id: "clinic-test",
  name: "Vitalis Odonto Teste",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

const TEST_RECEPTIONIST: User = {
  id: "user-rec-1",
  clinic_id: TEST_CLINIC.id,
  auth_id: "auth-rec-1",
  full_name: "Ana Paula Costa",
  email: "ana.costa@vitalis.test",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const TEST_DENTISTS: User[] = [
  {
    id: "dent-camila",
    clinic_id: TEST_CLINIC.id,
    auth_id: "auth-dent-1",
    full_name: "Dra. Camila Rocha",
    email: "camila@vitalis.test",
    roles: ["dentista"],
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

const TEST_CHAIRS: Chair[] = [
  {
    id: "chair-1",
    clinic_id: TEST_CLINIC.id,
    name: "Cadeira 01 — Clínica Geral",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "chair-2",
    clinic_id: TEST_CLINIC.id,
    name: "Cadeira 02 — Endodontia",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
];

const TEST_PATIENTS: Patient[] = [
  {
    id: "pat-adult",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_RECEPTIONIST.id,
    full_name: "Mariana Figueiredo Nunes",
    birth_date: "1991-04-18",
    phone_e164: "+5591900000001",
    active: true,
    created_at: "2026-02-01T12:00:00.000Z",
    updated_at: "2026-02-01T12:00:00.000Z",
  },
  {
    id: "pat-minor",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_RECEPTIONIST.id,
    full_name: "Pedro Henrique Matos",
    birth_date: "2016-09-23",
    phone_e164: "+5591900000002",
    guardian: {
      full_name: "Fernanda Matos",
      relationship: "Mãe",
      phone_e164: "+5591900000003",
    },
    active: true,
    created_at: "2026-02-01T12:00:00.000Z",
    updated_at: "2026-02-01T12:00:00.000Z",
  },
  {
    id: "pat-adult-2",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_RECEPTIONIST.id,
    full_name: "Carlos Eduardo Tavares",
    birth_date: "1978-11-02",
    phone_e164: "+5591900000004",
    active: true,
    created_at: "2026-02-01T12:00:00.000Z",
    updated_at: "2026-02-01T12:00:00.000Z",
  },
];

function makeInitialAppointments(): Appointment[] {
  return [
    {
      id: "apt-adult-agendado",
      clinic_id: TEST_CLINIC.id,
      created_by: TEST_RECEPTIONIST.id,
      patient_id: "pat-adult",
      dentist_id: "dent-camila",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso(TEST_DATE, "09:00"),
      ends_at: localDateTimeToUtcIso(TEST_DATE, "09:30"),
      status: "agendado",
      reason: "Avaliação de dor no dente 16",
      notes: "Alergia a dipirona",
      created_at: "2026-11-20T12:00:00.000Z",
      updated_at: "2026-11-20T12:00:00.000Z",
    },
    {
      id: "apt-minor-agendado",
      clinic_id: TEST_CLINIC.id,
      created_by: TEST_RECEPTIONIST.id,
      patient_id: "pat-minor",
      dentist_id: "dent-lucas",
      chair_id: "chair-2",
      starts_at: localDateTimeToUtcIso(TEST_DATE, "10:00"),
      ends_at: localDateTimeToUtcIso(TEST_DATE, "10:30"),
      status: "agendado",
      reason: "Acompanhamento cárie",
      notes: "Paciente pediátrico",
      created_at: "2026-11-20T12:00:00.000Z",
      updated_at: "2026-11-20T12:00:00.000Z",
    },
    {
      id: "apt-future-em-atendimento",
      clinic_id: TEST_CLINIC.id,
      created_by: TEST_RECEPTIONIST.id,
      patient_id: "pat-adult-2",
      dentist_id: "dent-camila",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso(TEST_DATE, "16:00"),
      ends_at: localDateTimeToUtcIso(TEST_DATE, "16:30"),
      status: "em_atendimento",
      created_at: "2026-11-20T12:00:00.000Z",
      updated_at: "2026-11-20T12:00:00.000Z",
    },
  ];
}

const mocks = vi.hoisted(() => ({
  activeRepo: null as ScheduleRepository | null,
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  listPatients: vi.fn(),
  getPatientById: vi.fn(),
  listChairs: vi.fn<ScheduleRepository["listChairs"]>(),
  listDentists: vi.fn<ScheduleRepository["listDentists"]>(),
  listAppointments: vi.fn<ScheduleRepository["listAppointments"]>(),
  createAppointment: vi.fn<ScheduleRepository["createAppointment"]>(),
  rescheduleAppointment: vi.fn<ScheduleRepository["rescheduleAppointment"]>(),
  transitionStatus: vi.fn<ScheduleRepository["transitionStatus"]>(),
  recordArrival: vi.fn<ScheduleRepository["recordArrival"]>(),
  markWhatsAppClicked: vi.fn<ScheduleRepository["markWhatsAppClicked"]>(),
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
      getById: mocks.getPatientById,
    },
  };
});

vi.mock("@/features/schedule/api/schedule.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/schedule/api/schedule.repository")>();
  return {
    ...actual,
    scheduleRepository: {
      listChairs: mocks.listChairs,
      listDentists: mocks.listDentists,
      listAppointments: mocks.listAppointments,
      createAppointment: mocks.createAppointment,
      rescheduleAppointment: mocks.rescheduleAppointment,
      transitionStatus: mocks.transitionStatus,
      recordArrival: mocks.recordArrival,
      markWhatsAppClicked: mocks.markWhatsAppClicked,
    },
  };
});

import { createInMemoryScheduleRepository } from "@/features/schedule/api/schedule.repository";

function renderSchedulePage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );

  return render(<SchedulePage nowProvider={FIXED_NOW} />, { wrapper: Wrapper });
}

async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  comboboxName: RegExp | string,
  optionName: RegExp | string,
  container?: HTMLElement,
) {
  const trigger = container
    ? within(container).getByRole("combobox", { name: comboboxName })
    : screen.getByRole("combobox", { name: comboboxName });
  await user.click(trigger);
  const option = await screen.findByRole("option", { name: optionName });
  await user.click(option);
}

describe("SchedulePage — testes comportamentais DOM", () => {
  beforeEach(() => {
    const repo = createInMemoryScheduleRepository({
      initialAppointments: makeInitialAppointments(),
      chairs: TEST_CHAIRS,
      users: [TEST_RECEPTIONIST, ...TEST_DENTISTS],
      getPatientById: async (actor: ScheduleActor, patientId: string) =>
        TEST_PATIENTS.find((p) => p.id === patientId && p.clinic_id === actor.user.clinic_id) ??
        null,
      nowProvider: FIXED_NOW,
    });
    mocks.activeRepo = repo;

    mocks.getSession.mockResolvedValue({
      user: TEST_RECEPTIONIST,
      clinic: TEST_CLINIC,
      mode: "demo",
    });
    mocks.listPatients.mockResolvedValue(TEST_PATIENTS);
    mocks.getPatientById.mockImplementation(async (actor, id) => {
      return TEST_PATIENTS.find((p) => p.id === id && p.clinic_id === actor.clinicId) ?? null;
    });

    mocks.listChairs.mockImplementation((actor) => repo.listChairs(actor));
    mocks.listDentists.mockImplementation((actor) => repo.listDentists(actor));
    mocks.listAppointments.mockImplementation((actor, params) =>
      repo.listAppointments(actor, params),
    );
    mocks.createAppointment.mockImplementation((actor, input) =>
      repo.createAppointment(actor, input),
    );
    mocks.rescheduleAppointment.mockImplementation((actor, id, input) =>
      repo.rescheduleAppointment(actor, id, input),
    );
    mocks.transitionStatus.mockImplementation((actor, id, nextStatus) =>
      repo.transitionStatus(actor, id, nextStatus),
    );
    mocks.recordArrival.mockImplementation((actor, id) => repo.recordArrival(actor, id));
    mocks.markWhatsAppClicked.mockImplementation((actor, id) =>
      repo.markWhatsAppClicked(actor, id),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("abre o dialog e cria um agendamento válido atualizando grade e lista", async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const listRegion = await screen.findByRole("complementary", {
      name: "Lista de agendamentos do período",
    });
    await within(listRegion).findByText("Mariana Figueiredo Nunes");

    await user.click(screen.getByRole("button", { name: /^Novo agendamento$/i }));

    const dialog = await screen.findByRole("dialog", { name: /Novo agendamento/i });
    await selectOption(user, /Paciente/i, "Carlos Eduardo Tavares", dialog);
    await selectOption(user, /Dentista/i, /Dra\. Camila Rocha/, dialog);
    await selectOption(user, /Cadeira/i, /Cadeira 02/, dialog);
    await selectOption(user, /Início/i, "11:00", dialog);
    await selectOption(user, /Duração/i, "45 min", dialog);
    await user.type(within(dialog).getByLabelText(/Motivo administrativo/i), "Limpeza semestral");

    await user.click(within(dialog).getByRole("button", { name: "Criar agendamento" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(mocks.createAppointment).toHaveBeenCalledTimes(1);
    expect(mocks.createAppointment).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        patient_id: "pat-adult-2",
        dentist_id: "dent-camila",
        chair_id: "chair-2",
        starts_at: localDateTimeToUtcIso(TEST_DATE, "11:00"),
        ends_at: localDateTimeToUtcIso(TEST_DATE, "11:45"),
        reason: "Limpeza semestral",
      }),
    );

    const gridRegion = screen.getByRole("region", { name: "Grade da agenda" });
    expect(await within(gridRegion).findByText(/11:00–11:45 \(45m\)/)).toBeInTheDocument();
    expect(await within(listRegion).findByText(/11:00 \(45m\)/)).toBeInTheDocument();
    expect(within(listRegion).getByText("4 registro(s)")).toBeInTheDocument();
  });

  it("exibe erro de conflito retornado pelo repository sem criar duplicidade", async () => {
    const user = userEvent.setup();
    mocks.createAppointment.mockRejectedValueOnce(
      new ConflictError(
        "Conflito de horário: a cadeira selecionada já está ocupada neste intervalo.",
      ),
    );

    renderSchedulePage();

    const listRegion = await screen.findByRole("complementary", {
      name: "Lista de agendamentos do período",
    });
    await within(listRegion).findByText("Mariana Figueiredo Nunes");
    expect(within(listRegion).getByText("3 registro(s)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Novo agendamento$/i }));
    const dialog = await screen.findByRole("dialog", { name: /Novo agendamento/i });

    await selectOption(user, /Paciente/i, "Carlos Eduardo Tavares", dialog);
    await selectOption(user, /Dentista/i, /Dr\. Lucas Mendes/, dialog);
    await selectOption(user, /Cadeira/i, /Cadeira 01/, dialog);
    await selectOption(user, /Início/i, "11:00", dialog);

    await user.click(within(dialog).getByRole("button", { name: "Criar agendamento" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Conflito de horário: a cadeira selecionada já está ocupada neste intervalo.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(within(listRegion).getByText("3 registro(s)")).toBeInTheDocument();
  });

  it("executa transição de status válida e bloqueia transição inválida", async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const listRegion = await screen.findByRole("complementary", {
      name: "Lista de agendamentos do período",
    });
    const marianaBtn = await within(listRegion).findByRole("button", {
      name: /Mariana Figueiredo Nunes/i,
    });
    await user.click(marianaBtn);

    const detailDialog = await screen.findByRole("dialog", {
      name: /Mariana Figueiredo Nunes/i,
    });
    expect(
      within(detailDialog).queryByRole("button", { name: /Iniciar atendimento/i }),
    ).not.toBeInTheDocument();
    expect(
      within(detailDialog).queryByRole("button", { name: /Concluir/i }),
    ).not.toBeInTheDocument();

    await user.click(within(detailDialog).getByRole("button", { name: /^Confirmar$/i }));

    expect(mocks.transitionStatus).toHaveBeenCalledWith(
      expect.anything(),
      "apt-adult-agendado",
      "confirmado",
    );
    expect(await within(detailDialog).findByText("Confirmado")).toBeInTheDocument();
    expect(
      within(detailDialog).getByRole("button", { name: /Iniciar atendimento/i }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Agendamento futuro em_atendimento (16:00 > 12:00): concluir deve ser rejeitado pelo repository
    const carlosBtn = within(listRegion).getByRole("button", {
      name: /Carlos Eduardo Tavares/i,
    });
    await user.click(carlosBtn);

    const futureDialog = await screen.findByRole("dialog", {
      name: /Carlos Eduardo Tavares/i,
    });
    expect(
      within(futureDialog).queryByRole("button", { name: /^Confirmar$/i }),
    ).not.toBeInTheDocument();
    expect(
      within(futureDialog).queryByRole("button", { name: /^Cancelar$/i }),
    ).not.toBeInTheDocument();

    await user.click(within(futureDialog).getByRole("button", { name: /Concluir/i }));

    const alert = await within(futureDialog).findByRole("alert");
    expect(alert).toHaveTextContent("Não é possível concluir um agendamento futuro.");
    expect(within(futureDialog).getByText("Em atendimento")).toBeInTheDocument();
  });

  it("filtra agendamentos por dentista e por cadeira", async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const listRegion = await screen.findByRole("complementary", {
      name: "Lista de agendamentos do período",
    });
    const gridRegion = screen.getByRole("region", { name: "Grade da agenda" });
    await within(listRegion).findByText("Mariana Figueiredo Nunes");
    expect(within(listRegion).getByText("3 registro(s)")).toBeInTheDocument();

    await selectOption(user, "Filtrar por dentista", "Dr. Lucas Mendes");

    expect(within(listRegion).getByText("1 registro(s)")).toBeInTheDocument();
    expect(within(listRegion).getByText("Pedro Henrique Matos")).toBeInTheDocument();
    expect(within(listRegion).queryByText("Mariana Figueiredo Nunes")).not.toBeInTheDocument();
    expect(within(gridRegion).queryByText("Mariana Figueiredo Nunes")).not.toBeInTheDocument();

    await selectOption(user, "Filtrar por dentista", "Todos os dentistas");
    await selectOption(user, "Filtrar por cadeira", "Cadeira 01 — Clínica Geral");

    expect(within(listRegion).getByText("2 registro(s)")).toBeInTheDocument();
    expect(within(listRegion).getByText("Mariana Figueiredo Nunes")).toBeInTheDocument();
    expect(within(listRegion).getByText("Carlos Eduardo Tavares")).toBeInTheDocument();
    expect(within(listRegion).queryByText("Pedro Henrique Matos")).not.toBeInTheDocument();
  });

  it("gera link wa.me para adulto e menor/responsável via window.open sem dados clínicos", async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    renderSchedulePage();

    const listRegion = await screen.findByRole("complementary", {
      name: "Lista de agendamentos do período",
    });

    // Caso 1: Adulto
    const marianaBtn = await within(listRegion).findByRole("button", {
      name: /Mariana Figueiredo Nunes/i,
    });
    await user.click(marianaBtn);

    const adultDialog = await screen.findByRole("dialog", {
      name: /Mariana Figueiredo Nunes/i,
    });
    await user.click(within(adultDialog).getByRole("button", { name: /Confirmar via WhatsApp/i }));

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [adultUrl, adultTarget, adultFeatures] = openSpy.mock.calls[0] ?? [];
    expect(adultTarget).toBe("_blank");
    expect(adultFeatures).toBe("noopener,noreferrer");
    expect(typeof adultUrl).toBe("string");
    expect(String(adultUrl).startsWith("https://wa.me/5591900000001?text=")).toBe(true);

    const adultDecoded = decodeURIComponent(String(adultUrl).split("?text=")[1] ?? "");
    expect(adultDecoded).toBe(
      "Olá, Mariana. Sua consulta na Vitalis Odonto Teste está agendada para 23/11/2026 às 09:00, com Dra. Camila Rocha. Responda SIM para confirmar.",
    );
    expect(adultDecoded).not.toMatch(/dor|dente 16|dipirona|alergia/i);
    expect(mocks.markWhatsAppClicked).toHaveBeenCalledWith(expect.anything(), "apt-adult-agendado");
    expect(await within(adultDialog).findByText("Agendado")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Caso 2: Menor / Responsável
    const pedroBtn = within(listRegion).getByRole("button", {
      name: /Pedro Henrique Matos/i,
    });
    await user.click(pedroBtn);

    const minorDialog = await screen.findByRole("dialog", {
      name: /Pedro Henrique Matos/i,
    });
    await user.click(
      within(minorDialog).getByRole("button", { name: /WhatsApp \(Responsável\)/i }),
    );

    expect(openSpy).toHaveBeenCalledTimes(2);
    const [minorUrl, minorTarget, minorFeatures] = openSpy.mock.calls[1] ?? [];
    expect(minorTarget).toBe("_blank");
    expect(minorFeatures).toBe("noopener,noreferrer");
    expect(String(minorUrl).startsWith("https://wa.me/5591900000003?text=")).toBe(true);

    const minorDecoded = decodeURIComponent(String(minorUrl).split("?text=")[1] ?? "");
    expect(minorDecoded).toBe(
      "Olá, Fernanda Matos. A consulta de Pedro Henrique Matos na Vitalis Odonto Teste está agendada para 23/11/2026 às 10:00, com Dr. Lucas Mendes. Responda SIM para confirmar.",
    );
    expect(minorDecoded).not.toMatch(/cárie|pediátrico/i);
    expect(mocks.markWhatsAppClicked).toHaveBeenCalledWith(expect.anything(), "apt-minor-agendado");
    expect(await within(minorDialog).findByText("Agendado")).toBeInTheDocument();
  });

  it("valida foco inicial, navegação por teclado e fechamento do dialog", async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const gridRegion = await screen.findByRole("region", { name: "Grade da agenda" });
    await within(gridRegion).findByText("Mariana Figueiredo Nunes");

    const newButton = screen.getByRole("button", { name: /^Novo agendamento$/i });
    newButton.focus();
    expect(newButton).toHaveFocus();

    await user.keyboard("{Enter}");

    const dialog = await screen.findByRole("dialog", { name: /Novo agendamento/i });
    const patientCombo = within(dialog).getByRole("combobox", { name: /Paciente/i });
    expect(patientCombo).toHaveFocus();

    await user.tab();
    expect(within(dialog).getByRole("combobox", { name: /Dentista/i })).toHaveFocus();

    await user.tab();
    expect(within(dialog).getByRole("combobox", { name: /Cadeira/i })).toHaveFocus();

    await user.tab();
    expect(within(dialog).getByLabelText(/Data \*/i)).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(newButton).toHaveFocus();
    });

    // Abertura por teclado em slot vazio da grade e fechamento pelo botão Cancelar
    const slotButton = within(gridRegion).getByRole("button", {
      name: "Novo agendamento para Dra. Camila Rocha às 11:00",
    });
    slotButton.focus();
    expect(slotButton).toHaveFocus();

    await user.keyboard("{Enter}");
    const slotDialog = await screen.findByRole("dialog", { name: /Novo agendamento/i });
    expect(within(slotDialog).getByRole("combobox", { name: /Dentista/i })).toHaveTextContent(
      /Dra\. Camila Rocha/,
    );
    expect(within(slotDialog).getByRole("combobox", { name: /Início/i })).toHaveTextContent(
      "11:00",
    );

    const cancelButton = within(slotDialog).getByRole("button", { name: "Cancelar" });
    cancelButton.focus();
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(slotButton).toHaveFocus();
    });

    // Abertura e fechamento por teclado do dialog de detalhes preservando retorno de foco
    const aptCard = within(gridRegion).getByRole("button", {
      name: /Mariana Figueiredo Nunes/i,
    });
    aptCard.focus();
    await user.keyboard("{Enter}");
    expect(
      await screen.findByRole("dialog", { name: /Mariana Figueiredo Nunes/i }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(aptCard).toHaveFocus();
    });
  });
});
