import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Anamnesis, ClinicalEvolution, Clinic, Patient, User } from "@/shared/types/domain";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { AnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";
import type { EvolutionsRepository } from "@/features/clinical/evolutions/api/evolutions.repository";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { RequirePermission } from "@/features/auth";
import { ClinicalRecordPage } from "@/features/clinical/pages/ClinicalRecordPage";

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

const INITIAL_ANAMNESES: Anamnesis[] = [
  {
    id: "anam-v1",
    clinic_id: CLINIC.id,
    patient_id: PATIENT.id,
    author_id: DENTIST.id,
    version: 1,
    is_current: false,
    chief_complaint: "Sensibilidade inicial",
    allergies: [{ substance: "Penicilina", reaction: "Urticária", active: true }],
    medications: [],
    hypertension: "desconhecido",
    diabetes: "nao",
    uses_anticoagulants: "desconhecido",
    pregnancy: "nao",
    created_at: "2026-02-01T14:00:00.000Z",
  },
  {
    id: "anam-v2",
    clinic_id: CLINIC.id,
    patient_id: PATIENT.id,
    author_id: DENTIST.id,
    version: 2,
    is_current: true,
    chief_complaint: "Revisão pós-endodontia",
    allergies: [{ substance: "Penicilina", reaction: "Urticária", active: true }],
    medications: [],
    hypertension: "sim",
    diabetes: "nao",
    uses_anticoagulants: "desconhecido",
    pregnancy: "nao",
    created_at: "2026-02-15T10:00:00.000Z",
  },
];

const INITIAL_EVOLUTIONS: ClinicalEvolution[] = [
  {
    id: "evo-1",
    clinic_id: CLINIC.id,
    patient_id: PATIENT.id,
    author_id: DENTIST.id,
    subjective: "Dor leve ao mastigar",
    objective: "Elemento 16 íntegro",
    assessment: "Evolução pós-endodôntica estável",
    plan: "Reavaliar em 15 dias",
    created_at: "2026-02-15T11:00:00.000Z",
  },
];

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  getPatientById: vi.fn(),
  getCurrent: vi.fn<AnamnesisRepository["getCurrent"]>(),
  getAlertSummary: vi.fn<AnamnesisRepository["getAlertSummary"]>(),
  listVersions: vi.fn<AnamnesisRepository["listVersions"]>(),
  createVersion: vi.fn<AnamnesisRepository["createVersion"]>(),
  listEvolutions: vi.fn<EvolutionsRepository["listByPatient"]>(),
  createEvolution: vi.fn<EvolutionsRepository["createEvolution"]>(),
  createAddendum: vi.fn<EvolutionsRepository["createAddendum"]>(),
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
      getCurrent: mocks.getCurrent,
      getAlertSummary: mocks.getAlertSummary,
      listVersions: mocks.listVersions,
      createVersion: mocks.createVersion,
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
      listByPatient: mocks.listEvolutions,
      createEvolution: mocks.createEvolution,
      createAddendum: mocks.createAddendum,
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

import { createInMemoryAnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";
import { createInMemoryEvolutionsRepository } from "@/features/clinical/evolutions/api/evolutions.repository";

function renderClinicalRoute(initialPath = `/pacientes/${PATIENT.id}/prontuario`) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>{children}</MemoryRouter>
    </QueryClientProvider>
  );

  return render(
    <Routes>
      <Route path="/pacientes/:patientId" element={<PatientLayout />}>
        <Route
          path="prontuario"
          element={
            <RequirePermission permission="clinical:access">
              <ClinicalRecordPage />
            </RequirePermission>
          }
        />
        <Route path="dados" element={<div>Dados do paciente</div>} />
      </Route>
    </Routes>,
    { wrapper: Wrapper },
  );
}

describe("PatientLayout + ClinicalRecordPage — testes comportamentais DOM", () => {
  beforeEach(() => {
    const anamRepo = createInMemoryAnamnesisRepository({
      initialAnamneses: INITIAL_ANAMNESES,
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T14:00:00.000Z"),
    });
    const evoRepo = createInMemoryEvolutionsRepository({
      initialEvolutions: INITIAL_EVOLUTIONS,
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === CLINIC.id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-22T14:05:00.000Z"),
    });

    mocks.getSession.mockResolvedValue({ user: DENTIST, clinic: CLINIC, mode: "demo" });
    mocks.getPatientById.mockResolvedValue(PATIENT);
    mocks.listAppointments.mockResolvedValue([]);

    mocks.getCurrent.mockImplementation((actor, id) => anamRepo.getCurrent(actor, id));
    mocks.getAlertSummary.mockImplementation((actor, id) => anamRepo.getAlertSummary(actor, id));
    mocks.listVersions.mockImplementation((actor, id) => anamRepo.listVersions(actor, id));
    mocks.createVersion.mockImplementation((actor, id, input) =>
      anamRepo.createVersion(actor, id, input),
    );

    mocks.listEvolutions.mockImplementation((actor, id) => evoRepo.listByPatient(actor, id));
    mocks.createEvolution.mockImplementation((actor, id, input) =>
      evoRepo.createEvolution(actor, id, input),
    );
    mocks.createAddendum.mockImplementation((actor, id, supId, input) =>
      evoRepo.createAddendum(actor, id, supId, input),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exibe CriticalAlertsBar derivada da anamnese vigente com desconhecido ≠ nao e versiona anamnese", async () => {
    const user = userEvent.setup();
    renderClinicalRoute();

    const alertsBar = await screen.findByRole("region", {
      name: "Alertas clínicos do paciente",
    });

    expect(await within(alertsBar).findByText("Alergia: Penicilina")).toBeInTheDocument();
    expect(within(alertsBar).getByText("Hipertensão")).toBeInTheDocument();
    expect(within(alertsBar).getByText(/Não informado \(1\) — pendência/)).toBeInTheDocument();

    // Expandir detalhes
    const expandBtn = within(alertsBar).getByRole("button", { name: /Ver detalhes \(v2\)/i });
    await user.click(expandBtn);
    expect(within(alertsBar).getByText(/Penicilina — reação: Urticária/)).toBeInTheDocument();
    expect(within(alertsBar).getByText(/Uso de anticoagulantes\./)).toBeInTheDocument();

    // Criar nova versão v3 marcando Gestação = Sim e Anticoagulantes = Não
    const pregnancyGroup = screen.getByRole("group", { name: "Gestação" });
    await user.click(within(pregnancyGroup).getByRole("radio", { name: "Sim" }));

    const anticoagGroup = screen.getByRole("group", { name: "Uso de anticoagulantes" });
    await user.click(within(anticoagGroup).getByRole("radio", { name: "Não" }));

    await user.click(screen.getByRole("button", { name: /Salvar nova versão \(v3\)/i }));

    await waitFor(() => {
      expect(within(alertsBar).getByText("Gestante")).toBeInTheDocument();
    });
    expect(within(alertsBar).queryByText(/Não informado/)).not.toBeInTheDocument();

    // Histórico preserva v1, v2 e v3
    const historyAside = screen.getByRole("complementary", { name: "Versões da anamnese" });
    expect(within(historyAside).getByText("Versão v3")).toBeInTheDocument();
    expect(within(historyAside).getByText("Versão v2")).toBeInTheDocument();
    expect(within(historyAside).getByText("Versão v1")).toBeInTheDocument();
  });

  it("registra evolução SOAP e cria adendo preservando o registro original", async () => {
    const user = userEvent.setup();
    renderClinicalRoute();

    await screen.findByText("Alergia: Penicilina");
    await user.click(screen.getByRole("tab", { name: "Evoluções SOAP" }));

    const timeline = await screen.findByRole("region", {
      name: "Timeline de evoluções clínicas",
    });
    expect(within(timeline).getByText("Dor leve ao mastigar")).toBeInTheDocument();

    await user.click(within(timeline).getByRole("button", { name: "Adicionar adendo" }));

    const dialog = await screen.findByRole("dialog", { name: /Adicionar adendo/i });
    await user.type(
      within(dialog).getByLabelText(/Subjetivo \(S\)/i),
      "Retificação: dor apenas ao frio",
    );
    await user.type(within(dialog).getByLabelText(/Objetivo \(O\)/i), "Teste percussão negativo");
    await user.type(within(dialog).getByLabelText(/Avaliação \(A\)/i), "Pós-operatório normal");
    await user.type(within(dialog).getByLabelText(/Plano \(P\)/i), "Manter acompanhamento");

    await user.click(within(dialog).getByRole("button", { name: "Registrar adendo" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(within(timeline).getByText("Adendo")).toBeInTheDocument();
    expect(within(timeline).getByText("Retificação: dor apenas ao frio")).toBeInTheDocument();
    // Registro original permanece intacto
    expect(within(timeline).getByText("Dor leve ao mastigar")).toBeInTheDocument();
  });

  it("permite recepcionista ver alertas na barra e bloqueia edição/acesso clínico", async () => {
    mocks.getSession.mockResolvedValue({ user: RECEPTIONIST, clinic: CLINIC, mode: "demo" });
    renderClinicalRoute(`/pacientes/${PATIENT.id}/prontuario`);

    const alertsBar = await screen.findByRole("region", {
      name: "Alertas clínicos do paciente",
    });
    expect(await within(alertsBar).findByText("Alergia: Penicilina")).toBeInTheDocument();
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Prontuário & Anamnese" })).not.toBeInTheDocument();
  });
});
