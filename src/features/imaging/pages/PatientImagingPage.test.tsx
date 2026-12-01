import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Clinic, Patient, User } from "@/shared/types/domain";
import type { AuthSession } from "@/features/auth/api/auth.repository";
import type { ImagingRepository } from "@/features/imaging/api/imaging.repository";
import { deriveClinicalAlerts } from "@/features/clinical";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PatientImagingPage } from "@/features/imaging/pages/PatientImagingPage";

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

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession | null>>(),
  getPatientById: vi.fn(),
  getAlertSummary: vi.fn(),
  listByPatient: vi.fn<ImagingRepository["listByPatient"]>(),
  create: vi.fn<ImagingRepository["create"]>(),
  archive: vi.fn<ImagingRepository["archive"]>(),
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

vi.mock("@/features/imaging/api/imaging.repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/imaging/api/imaging.repository")>();
  return {
    ...actual,
    imagingRepository: {
      listByPatient: mocks.listByPatient,
      create: mocks.create,
      archive: mocks.archive,
    },
  };
});

import { createInMemoryImagingRepository } from "@/features/imaging/api/imaging.repository";

function renderImagingPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/pacientes/${PATIENT.id}/imagens`]}>{children}</MemoryRouter>
    </QueryClientProvider>
  );

  return render(
    <Routes>
      <Route path="/pacientes/:patientId" element={<PatientLayout />}>
        <Route path="imagens" element={<PatientImagingPage />} />
      </Route>
    </Routes>,
    { wrapper: Wrapper },
  );
}

describe("PatientImagingPage — galeria clínica e negatoscópio", () => {
  beforeEach(() => {
    const repo = createInMemoryImagingRepository({
      getPatientById: async (actor, id) =>
        actor.user.clinic_id === CLINIC.id && id === PATIENT.id ? PATIENT : null,
      nowProvider: () => new Date("2026-11-28T15:00:00.000Z"),
    });

    mocks.getSession.mockResolvedValue({ user: DENTIST, clinic: CLINIC, mode: "demo" });
    mocks.getPatientById.mockResolvedValue(PATIENT);
    mocks.getAlertSummary.mockResolvedValue(deriveClinicalAlerts(null));
    mocks.listByPatient.mockImplementation((actor, patId, params) =>
      repo.listByPatient(actor, patId, params),
    );
    mocks.create.mockImplementation((actor, patId, input) => repo.create(actor, patId, input));
    mocks.archive.mockImplementation((actor, patId, imgId, input) =>
      repo.archive(actor, patId, imgId, input),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("anexa radiografia, abre negatoscópio interativo (zoom/rotação/inversão) e arquiva sem hard delete", async () => {
    const user = userEvent.setup();
    renderImagingPage();

    expect(await screen.findByText(/Nenhum exame de imagem encontrado/i)).toBeInTheDocument();

    const fileInput = document.getElementById("imaging-file-input") as HTMLInputElement;
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const file = new File([pngBytes], "rx-molar-26.png", { type: "image/png" });

    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(screen.getByText(/Arquivo selecionado: rx-molar-26\.png/i)).toBeInTheDocument();
    });

    const titleInput = screen.getByLabelText("Título do exame");
    await user.clear(titleInput);
    await user.type(titleInput, "Periapical Molar 26");
    await user.type(screen.getByLabelText("Dente FDI (opcional)"), "26");
    await user.type(
      screen.getByLabelText(/Laudo \/ Observações clínicas/i),
      "Raiz distal preservada",
    );

    await user.click(screen.getByRole("button", { name: /Salvar exame no prontuário/i }));

    expect(await screen.findByText("Periapical Molar 26")).toBeInTheDocument();
    expect(screen.getByText("Dente 26")).toBeInTheDocument();

    // Abrir visualizador Negatoscópio
    await user.click(screen.getByRole("button", { name: /^Negatoscópio$/i }));

    const dialog = await screen.findByRole("dialog", { name: /Periapical Molar 26/i });
    expect(within(dialog).getByLabelText("Nível de zoom")).toHaveTextContent("100%");

    await user.click(within(dialog).getByRole("button", { name: "Aumentar zoom" }));
    expect(within(dialog).getByLabelText("Nível de zoom")).toHaveTextContent("125%");

    await user.click(within(dialog).getByRole("button", { name: "Girar 90 graus" }));
    expect(within(dialog).getByRole("button", { name: "Girar 90 graus" })).toHaveTextContent("90°");

    const negatoscopeBtn = within(dialog).getByRole("button", { name: /Negatoscópio/i });
    await user.click(negatoscopeBtn);
    expect(negatoscopeBtn).toHaveAttribute("aria-pressed", "true");

    await user.keyboard("{Escape}");

    // Arquivar com motivo (preservando histórico)
    await user.click(screen.getByRole("button", { name: /^Arquivar$/i }));
    const archiveDialog = await screen.findByRole("dialog", { name: /Arquivar exame de imagem/i });
    await user.type(
      within(archiveDialog).getByLabelText("Motivo do arquivamento"),
      "Substituída por tomada digital nítida",
    );
    await user.click(within(archiveDialog).getByRole("button", { name: "Confirmar arquivamento" }));

    await waitFor(() => {
      expect(screen.queryByText("Periapical Molar 26")).not.toBeInTheDocument();
    });

    await user.click(screen.getByLabelText("Mostrar arquivadas"));
    expect(await screen.findByText("Periapical Molar 26")).toBeInTheDocument();
    expect(screen.getByText("Arquivada")).toBeInTheDocument();
  });
});
