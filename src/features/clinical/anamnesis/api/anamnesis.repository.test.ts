import { describe, expect, it } from "vitest";
import type { Patient, User } from "@/shared/types/domain";
import { ForbiddenError } from "@/shared/api/client";
import { createInMemoryAnamnesisRepository } from "@/features/clinical/anamnesis/api/anamnesis.repository";

const DENTIST: User = {
  id: "dent-1",
  clinic_id: "clinic-a",
  auth_id: "auth-d1",
  full_name: "Dra. Camila",
  email: "camila@a.demo",
  roles: ["dentista"],
  cro: "CRO-PA 4120",
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const RECEPTIONIST: User = {
  id: "rec-1",
  clinic_id: "clinic-a",
  auth_id: "auth-r1",
  full_name: "Ana Recepção",
  email: "ana@a.demo",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const PATIENT: Patient = {
  id: "pat-1",
  clinic_id: "clinic-a",
  created_by: "rec-1",
  full_name: "Mariana Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("InMemoryAnamnesisRepository", () => {
  it("versiona atomicamente mantendo única is_current e histórico legível", async () => {
    const repo = createInMemoryAnamnesisRepository({
      initialAnamneses: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
    });

    const v1 = await repo.createVersion({ user: DENTIST }, PATIENT.id, {
      chief_complaint: "Dor leve ao mastigar",
      allergies: [],
      medications: [],
      hypertension: "desconhecido",
      diabetes: "nao",
      uses_anticoagulants: "desconhecido",
      pregnancy: "nao",
    });
    expect(v1.version).toBe(1);
    expect(v1.is_current).toBe(true);

    const v2 = await repo.createVersion({ user: DENTIST }, PATIENT.id, {
      chief_complaint: "Retorno com alergia informada",
      allergies: [{ substance: "Penicilina", reaction: "Urticária", active: true }],
      medications: [],
      hypertension: "sim",
      diabetes: "nao",
      uses_anticoagulants: "nao",
      pregnancy: "nao",
    });
    expect(v2.version).toBe(2);
    expect(v2.is_current).toBe(true);

    const current = await repo.getCurrent({ user: DENTIST }, PATIENT.id);
    expect(current?.version).toBe(2);

    const versions = await repo.listVersions({ user: DENTIST }, PATIENT.id);
    expect(versions).toHaveLength(2);
    expect(versions[0]?.version).toBe(2);
    expect(versions[0]?.is_current).toBe(true);
    expect(versions[1]?.version).toBe(1);
    expect(versions[1]?.is_current).toBe(false);
    expect(versions[1]?.hypertension).toBe("desconhecido");
  });

  it("permite recepcionista ler alertas vigentes e bloqueia edição/histórico clínico", async () => {
    const repo = createInMemoryAnamnesisRepository({
      initialAnamneses: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
    });
    await repo.createVersion({ user: DENTIST }, PATIENT.id, {
      chief_complaint: "Consulta inicial",
      allergies: [{ substance: "Látex", active: true }],
      medications: [],
      hypertension: "nao",
      diabetes: "nao",
      uses_anticoagulants: "nao",
      pregnancy: "nao",
    });

    const alertSummary = await repo.getAlertSummary({ user: RECEPTIONIST }, PATIENT.id);
    expect(alertSummary.hasAnamnesis).toBe(true);
    expect(alertSummary.criticalAlerts.some((a) => a.label.includes("Látex"))).toBe(true);
    expect("chief_complaint" in alertSummary).toBe(false);

    await expect(repo.getCurrent({ user: RECEPTIONIST }, PATIENT.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(repo.listVersions({ user: RECEPTIONIST }, PATIENT.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      repo.createVersion({ user: RECEPTIONIST }, PATIENT.id, {
        chief_complaint: "Tentativa indevida",
        allergies: [],
        medications: [],
        hypertension: "nao",
        diabetes: "nao",
        uses_anticoagulants: "nao",
        pregnancy: "nao",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
