import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Appointment, Clinic, Patient, TreatmentPlan, User } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import { createDemoPlansStore, type InMemoryDemoPlansStore } from "@/shared/api/demo-plans-store";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import { OpportunitiesPage } from "@/features/opportunities/pages/OpportunitiesPage";

const TEST_CLINIC: Clinic = {
  id: "clinic-crm-test",
  name: "Vitalis Odonto Centro",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

const TEST_USER: User = {
  id: "user-rec-1",
  clinic_id: TEST_CLINIC.id,
  auth_id: "auth-rec-1",
  full_name: "Ana Paula Costa",
  email: "ana@vitalis.test",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const PATIENTS: Patient[] = [
  {
    id: "pat-budget",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_USER.id,
    full_name: "Mariana Figueiredo Nunes",
    birth_date: "1991-04-18",
    phone_e164: "+5591988881001",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "pat-minor-missed",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_USER.id,
    full_name: "Pedro Henrique Matos",
    birth_date: "2016-09-23",
    phone_e164: "+5591988881002",
    guardian: {
      full_name: "Fernanda Matos",
      relationship: "Mãe",
      phone_e164: "+5591999993003",
    },
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "pat-recall",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_USER.id,
    full_name: "Carlos Eduardo Tavares",
    birth_date: "1978-11-02",
    phone_e164: "+5591988881004",
    next_recall_date: "2026-10-15",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
];

const PLANS: TreatmentPlan[] = [
  {
    id: "plan-open-1",
    clinic_id: TEST_CLINIC.id,
    patient_id: "pat-budget",
    dentist_id: "dent-1",
    created_by: "dent-1",
    title: "Reabilitação Estética",
    status: "rascunho",
    subtotal_cents: toCents(195000),
    discount_cents: toCents(0),
    total_cents: toCents(195000),
    created_at: "2026-11-15T14:00:00.000Z",
    updated_at: "2026-11-15T14:00:00.000Z",
  },
];

const APPOINTMENTS: Appointment[] = [
  {
    id: "apt-missed-1",
    clinic_id: TEST_CLINIC.id,
    created_by: TEST_USER.id,
    patient_id: "pat-minor-missed",
    dentist_id: "dent-2",
    chair_id: "chair-1",
    starts_at: "2026-11-18T13:00:00.000Z",
    ends_at: "2026-11-18T13:30:00.000Z",
    status: "faltou",
    reason: "Pulpotomia dente 75 com dor aguda",
    created_at: "2026-11-10T12:00:00.000Z",
    updated_at: "2026-11-18T14:00:00.000Z",
  },
];

const mocks = vi.hoisted(() => ({
  activePlansStore: null as InMemoryDemoPlansStore | null,
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  listPatients: vi.fn(),
  listAppointments: vi.fn(),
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
      listAppointments: mocks.listAppointments,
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

function renderOpportunitiesPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/oportunidades"]}>
        <OpportunitiesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("OpportunitiesPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-27T15:00:00.000Z"));

    mocks.activePlansStore = createDemoPlansStore(PLANS, []);
    mocks.getSession.mockResolvedValue({
      user: TEST_USER,
      clinic: TEST_CLINIC,
      mode: "demo",
    });
    mocks.listPatients.mockResolvedValue(PATIENTS);
    mocks.listAppointments.mockResolvedValue(APPOINTMENTS);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("displays all 3 opportunity categories with contextual links and filters by type/search/inactivity", async () => {
    const user = userEvent.setup();
    renderOpportunitiesPage();

    const list = await screen.findByRole("list", { name: "Lista de oportunidades acionáveis" });
    expect(within(list).getByText("Mariana Figueiredo Nunes")).toBeInTheDocument();
    expect(within(list).getByText("Pedro Henrique Matos")).toBeInTheDocument();
    expect(within(list).getByText("Carlos Eduardo Tavares")).toBeInTheDocument();

    // Verify contextual navigation links
    const openBudgetLink = within(list).getByRole("link", { name: /Abrir orçamento/i });
    expect(openBudgetLink).toHaveAttribute("href", "/pacientes/pat-budget/planos/plan-open-1");

    const rescheduleLinks = within(list).getAllByRole("link", { name: /Reagendar/i });
    expect(rescheduleLinks).toHaveLength(2);
    const hrefs = rescheduleLinks.map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.some((href) => href.includes("/agenda?novo=1&patientId=pat-minor-missed"))).toBe(
      true,
    );
    expect(hrefs.some((href) => href.includes("/agenda?novo=1&patientId=pat-recall"))).toBe(true);

    // Filter by category (Falta / Cancelamento)
    await user.click(screen.getByLabelText("Filtrar por tipo de oportunidade"));
    await user.click(await screen.findByRole("option", { name: /Falta \/ Cancelamento/i }));

    expect(within(list).getByText("Pedro Henrique Matos")).toBeInTheDocument();
    expect(within(list).queryByText("Mariana Figueiredo Nunes")).not.toBeInTheDocument();
    expect(within(list).queryByText("Carlos Eduardo Tavares")).not.toBeInTheDocument();

    // Reset category to All and change inactivity threshold to 15 days (plan is 12 days old -> excluded)
    await user.click(screen.getByLabelText("Filtrar por tipo de oportunidade"));
    await user.click(await screen.findByRole("option", { name: /Todos os tipos/i }));
    expect(within(list).getByText("Mariana Figueiredo Nunes")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Dias de inatividade do orçamento"));
    await user.click(await screen.findByRole("option", { name: /15\+ dias/i }));

    await waitFor(() => {
      const updatedList = screen.getByRole("list", { name: "Lista de oportunidades acionáveis" });
      expect(within(updatedList).queryByText("Mariana Figueiredo Nunes")).not.toBeInTheDocument();
      expect(within(updatedList).getByText("Pedro Henrique Matos")).toBeInTheDocument();
      expect(within(updatedList).getByText("Carlos Eduardo Tavares")).toBeInTheDocument();
    });

    // Search filter
    await user.type(screen.getByLabelText("Buscar oportunidades"), "Carlos");
    const filteredList = screen.getByRole("list", { name: "Lista de oportunidades acionáveis" });
    expect(within(filteredList).getByText("Carlos Eduardo Tavares")).toBeInTheDocument();
    expect(within(filteredList).queryByText("Pedro Henrique Matos")).not.toBeInTheDocument();
  });

  it("opens manual wa.me links with noopener/noreferrer targeting guardian for minors and zero clinical data", async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    renderOpportunitiesPage();

    await screen.findByText("Pedro Henrique Matos");

    // Click WhatsApp for minor (missed appointment)
    await user.click(
      screen.getByRole("button", {
        name: /Enviar WhatsApp para Pedro Henrique Matos/i,
      }),
    );

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [minorUrl, minorTarget, minorFeatures] = openSpy.mock.calls[0] as [
      string,
      string,
      string,
    ];
    expect(minorTarget).toBe("_blank");
    expect(minorFeatures).toBe("noopener,noreferrer");
    expect(minorUrl.startsWith("https://wa.me/5591999993003?text=")).toBe(true);
    const decodedMinorText = decodeURIComponent(minorUrl.split("?text=")[1]);
    expect(decodedMinorText).toContain("Fernanda Matos");
    expect(decodedMinorText.toLowerCase()).not.toContain("pulpotomia");
    expect(decodedMinorText.toLowerCase()).not.toContain("dor aguda");
    expect(decodedMinorText.toLowerCase()).not.toContain("75");

    // Click WhatsApp for adult (open budget)
    await user.click(
      screen.getByRole("button", {
        name: /Enviar WhatsApp para Mariana Figueiredo Nunes/i,
      }),
    );

    expect(openSpy).toHaveBeenCalledTimes(2);
    const [adultUrl] = openSpy.mock.calls[1] as [string, string, string];
    expect(adultUrl.startsWith("https://wa.me/5591988881001?text=")).toBe(true);
    const decodedAdultText = decodeURIComponent(adultUrl.split("?text=")[1]);
    expect(decodedAdultText).toContain("Mariana");
    expect(decodedAdultText.toLowerCase()).not.toContain("reabilitação estética");
  });
});
