import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Clinic, OdontogramRecord, Patient, ToothFDI, User } from "@/shared/types/domain";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { AnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";
import type { OdontogramRepository } from "@/features/odontogram/api/odontogram.repository";
import type { PreliminaryPlanItem } from "@/features/odontogram/lib/odontogram-rules";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { OdontogramPage } from "@/features/odontogram/pages/OdontogramPage";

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

const PATIENT: Patient = {
  id: "pat-1",
  clinic_id: CLINIC.id,
  created_by: DENTIST.id,
  full_name: "Mariana Figueiredo Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-02-01T12:00:00.000Z",
  updated_at: "2026-02-01T12:00:00.000Z",
};

const INITIAL_RECORDS: OdontogramRecord[] = [
  {
    id: "odo-1",
    clinic_id: CLINIC.id,
    patient_id: PATIENT.id,
    created_by: DENTIST.id,
    tooth_fdi: "16" as ToothFDI,
    faces: [],
    whole_tooth: true,
    state: "canal_endodontia",
    active: true,
    created_at: "2026-02-01T14:20:00.000Z",
  },
  {
    id: "odo-2",
    clinic_id: CLINIC.id,
    patient_id: PATIENT.id,
    created_by: DENTIST.id,
    tooth_fdi: "16" as ToothFDI,
    faces: ["O/I"],
    whole_tooth: false,
    state: "restaurado",
    active: true,
    created_at: "2026-02-01T14:25:00.000Z",
  },
];

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  getPatientById: vi.fn(),
  getCurrentAnamnesis: vi.fn<AnamnesisRepository["getCurrent"]>(),
  getAlertSummary: vi.fn<AnamnesisRepository["getAlertSummary"]>(),
  listRecords: vi.fn<OdontogramRepository["listRecords"]>(),
  addRecord: vi.fn<OdontogramRepository["addRecord"]>(),
  closeRecord: vi.fn<OdontogramRepository["closeRecord"]>(),
  listPreliminaryPlanItems: vi.fn<OdontogramRepository["listPreliminaryPlanItems"]>(),
  addPreliminaryPlanItem: vi.fn<OdontogramRepository["addPreliminaryPlanItem"]>(),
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

vi.mock("@/features/odontogram/api/odontogram.repository", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/odontogram/api/odontogram.repository")>();
  return {
    ...actual,
    odontogramRepository: {
      listRecords: mocks.listRecords,
      getRecordById: vi.fn(),
      addRecord: mocks.addRecord,
      closeRecord: mocks.closeRecord,
      listPreliminaryPlanItems: mocks.listPreliminaryPlanItems,
      addPreliminaryPlanItem: mocks.addPreliminaryPlanItem,
      consumePreliminaryPlanItems: vi.fn().mockResolvedValue(0),
    },
  };
});

import { createInMemoryOdontogramRepository } from "@/features/odontogram/api/odontogram.repository";
import { deriveClinicalAlerts } from "@/features/clinical";

function renderOdontogram(onEmit?: (item: PreliminaryPlanItem) => void) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/pacientes/${PATIENT.id}/odontograma`]}>
        {children}
      </MemoryRouter>
    </QueryClientProvider>
  );

  return render(
    <Routes>
      <Route path="/pacientes/:patientId" element={<PatientLayout />}>
        <Route path="odontograma" element={<OdontogramPage onEmitPreliminaryPlanItem={onEmit} />} />
      </Route>
    </Routes>,
    { wrapper: Wrapper },
  );
}

describe("OdontogramPage — testes comportamentais DOM", () => {
  beforeEach(() => {
    const repo = createInMemoryOdontogramRepository({
      initialRecords: INITIAL_RECORDS,
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T15:00:00.000Z"),
    });

    mocks.getSession.mockResolvedValue({ user: DENTIST, clinic: CLINIC, mode: "demo" });
    mocks.getPatientById.mockResolvedValue(PATIENT);
    mocks.getCurrentAnamnesis.mockResolvedValue(null);
    mocks.getAlertSummary.mockResolvedValue(deriveClinicalAlerts(null));

    mocks.listRecords.mockImplementation((actor, id) => repo.listRecords(actor, id));
    mocks.addRecord.mockImplementation((actor, id, input) => repo.addRecord(actor, id, input));
    mocks.closeRecord.mockImplementation((actor, id, recId) => repo.closeRecord(actor, id, recId));
    mocks.listPreliminaryPlanItems.mockImplementation((actor, id) =>
      repo.listPreliminaryPlanItems(actor, id),
    );
    mocks.addPreliminaryPlanItem.mockImplementation((actor, id, input) =>
      repo.addPreliminaryPlanItem(actor, id, input),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renderiza odontograma SVG data-driven com coexistência canal + restauração e legenda textual", async () => {
    const { container } = renderOdontogram();

    const tooth16Btn = await screen.findByRole("button", { name: /^Dente 16:/i });
    expect(tooth16Btn).toHaveAttribute("aria-pressed", "true");
    expect(tooth16Btn.querySelector("svg")).not.toBeNull();
    expect(tooth16Btn.querySelector("[data-tooth-state='canal_endodontia']")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelectorAll("button[data-tooth-fdi] img")).toHaveLength(0);

    const legend = screen.getByRole("region", { name: "Legenda do odontograma" });
    expect(within(legend).getByText(/Canal \/ Endodontia/)).toBeInTheDocument();
    expect(within(legend).getByText(/Procedimento planejado/)).toBeInTheDocument();

    const detailAside = screen.getByRole("complementary", {
      name: "Detalhes do dente selecionado",
    });
    expect(
      within(detailAside).getByText(/Canal \/ Endodontia · Dente inteiro/),
    ).toBeInTheDocument();
    expect(within(detailAside).getByText(/Restaurado · O/)).toBeInTheDocument();
  });

  it("alterna permanente/decídua, resolve P/L/O/I, navega por teclado e adiciona ao plano sem apagar diagnóstico", async () => {
    const user = userEvent.setup();
    const emitted: PreliminaryPlanItem[] = [];
    renderOdontogram((item) => emitted.push(item));

    const tooth16Btn = await screen.findByRole("button", { name: /^Dente 16:/i });

    // Navegação por teclado entre dentes (ArrowRight: 16 -> 15)
    tooth16Btn.focus();
    await user.keyboard("{ArrowRight}");
    const tooth15Btn = screen.getByRole("button", { name: /^Dente 15:/i });
    expect(tooth15Btn).toHaveFocus();
    expect(tooth15Btn).toHaveAttribute("aria-pressed", "true");

    // Voltar para dente 16, verificar labels P e O e selecionar face V por teclado
    await user.keyboard("{ArrowLeft}");
    const detailAside = screen.getByRole("complementary", {
      name: "Detalhes do dente selecionado",
    });
    expect(within(detailAside).getByRole("button", { name: /P \(Palatina\)/ })).toBeInTheDocument();
    expect(within(detailAside).getByRole("button", { name: /O \(Oclusal\)/ })).toBeInTheDocument();

    const vestibularBtn = within(detailAside).getByRole("button", { name: /V \(Vestibular\)/ });
    const oclusalBtn = within(detailAside).getByRole("button", { name: /O \(Oclusal\)/ });
    await user.click(oclusalBtn);
    vestibularBtn.focus();
    await user.keyboard("{Enter}");
    expect(vestibularBtn).toHaveAttribute("aria-pressed", "true");

    await user.click(within(detailAside).getByRole("button", { name: "Registrar no odontograma" }));

    await waitFor(() => {
      expect(within(detailAside).getByText(/Cariado · V/)).toBeInTheDocument();
    });

    // Adicionar achado cariado ao plano emitindo item preliminar tipado e criando overlay
    const cariesItem = within(detailAside)
      .getByText(/Cariado · V/)
      .closest("li");
    expect(cariesItem).not.toBeNull();
    await user.click(
      within(cariesItem as HTMLElement).getByRole("button", { name: "Adicionar ao plano" }),
    );

    await waitFor(() => {
      expect(emitted).toHaveLength(1);
    });
    expect(emitted[0]).toMatchObject({
      tooth_fdi: "16",
      faces: ["V"],
      source_state: "cariado",
    });
    expect(emitted[0]?.odontogram_record_id).toBeTruthy();

    // Diagnóstico permanece ativo e overlay aparece no SVG do dente 16
    expect(within(detailAside).getByText(/Cariado · V/)).toBeInTheDocument();
    expect(
      tooth16Btn.querySelector("[data-tooth-overlay='procedimento_planejado']"),
    ).not.toBeNull();

    // Dentição mista exibe dente decíduo 55 e inferior anterior 41 com L e I
    await user.click(screen.getByRole("button", { name: "Mista" }));
    expect(screen.getByRole("button", { name: /^Dente 55:/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Dente 41:/i }));
    expect(within(detailAside).getByRole("button", { name: /L \(Lingual\)/ })).toBeInTheDocument();
    expect(within(detailAside).getByRole("button", { name: /I \(Incisal\)/ })).toBeInTheDocument();
  });
});
