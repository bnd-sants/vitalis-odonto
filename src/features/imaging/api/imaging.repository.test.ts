import { describe, expect, it } from "vitest";
import type { Clinic, Patient, User } from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { createInMemoryImagingRepository } from "@/features/imaging/api/imaging.repository";

const CLINIC_A: Clinic = {
  id: "clinic-a",
  name: "Clínica A",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

const DENTIST_A: User = {
  id: "dent-a",
  clinic_id: CLINIC_A.id,
  auth_id: "auth-da",
  full_name: "Dra. Camila",
  email: "camila@a.test",
  roles: ["dentista"],
  cro: "CRO-PA 4120",
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const RECEPTIONIST_A: User = {
  id: "rec-a",
  clinic_id: CLINIC_A.id,
  auth_id: "auth-ra",
  full_name: "Ana Recepção",
  email: "ana@a.test",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const DENTIST_CLINIC_B: User = {
  ...DENTIST_A,
  id: "dent-b",
  clinic_id: "clinic-b",
  auth_id: "auth-db",
};

const PATIENT_A: Patient = {
  id: "pat-a",
  clinic_id: CLINIC_A.id,
  created_by: RECEPTIONIST_A.id,
  full_name: "Mariana Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591900000001",
  active: true,
  created_at: "2026-02-01T12:00:00.000Z",
  updated_at: "2026-02-01T12:00:00.000Z",
};

const SAMPLE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("InMemoryImagingRepository", () => {
  const createRepo = () =>
    createInMemoryImagingRepository({
      getPatientById: async (actor, id) =>
        actor.user.clinic_id === CLINIC_A.id && id === PATIENT_A.id ? PATIENT_A : null,
      nowProvider: () => new Date("2026-11-28T15:00:00.000Z"),
    });

  it("inicia vazio em modo demo-in-memory e bloqueia recepcionista", async () => {
    const repo = createRepo();

    const list = await repo.listByPatient({ user: DENTIST_A }, PATIENT_A.id);
    expect(list).toEqual([]);

    await expect(repo.listByPatient({ user: RECEPTIONIST_A }, PATIENT_A.id)).rejects.toThrow(
      ForbiddenError,
    );
  });

  it("cria exame de imagem validando FDI e bloqueia isolamento cross-tenant", async () => {
    const repo = createRepo();

    await expect(
      repo.create({ user: DENTIST_A }, PATIENT_A.id, {
        category: "radiografia_periapical",
        title: "Periapical 29 inválido",
        exam_date: "2026-11-28",
        tooth_fdi: "29",
        file_name: "rx.png",
        mime_type: "image/png",
        size_bytes: 120,
        data_url: SAMPLE_DATA_URL,
      }),
    ).rejects.toThrow(ValidationError);

    const created = await repo.create({ user: DENTIST_A }, PATIENT_A.id, {
      category: "radiografia_periapical",
      title: "Periapical dente 26",
      exam_date: "2026-11-28",
      tooth_fdi: "26",
      file_name: "rx-26.png",
      mime_type: "image/png",
      size_bytes: 120,
      data_url: SAMPLE_DATA_URL,
      notes: "Lesão periapical discreta",
    });

    expect(created.tooth_fdi).toBe("26");
    expect(created.active).toBe(true);
    expect(created.clinic_id).toBe(CLINIC_A.id);

    await expect(repo.listByPatient({ user: DENTIST_CLINIC_B }, PATIENT_A.id)).rejects.toThrow(
      NotFoundError,
    );
  });

  it("arquiva exame preservando histórico sem hard delete e impede arquivamento duplicado", async () => {
    const repo = createRepo();
    const created = await repo.create({ user: DENTIST_A }, PATIENT_A.id, {
      category: "foto_intraoral",
      title: "Foto oclusal superior",
      exam_date: "2026-11-28",
      file_name: "oclusal.png",
      mime_type: "image/png",
      size_bytes: 256,
      data_url: SAMPLE_DATA_URL,
    });

    const archived = await repo.archive({ user: DENTIST_A }, PATIENT_A.id, created.id, {
      reason: "Substituída por foto com melhor iluminação",
    });

    expect(archived.active).toBe(false);
    expect(archived.archive_reason).toBe("Substituída por foto com melhor iluminação");
    expect(archived.archived_by).toBe(DENTIST_A.id);

    expect(await repo.listByPatient({ user: DENTIST_A }, PATIENT_A.id)).toHaveLength(0);
    expect(
      await repo.listByPatient({ user: DENTIST_A }, PATIENT_A.id, { includeArchived: true }),
    ).toHaveLength(1);

    await expect(
      repo.archive({ user: DENTIST_A }, PATIENT_A.id, created.id, {
        reason: "Tentativa duplicada",
      }),
    ).rejects.toThrow(ConflictError);
  });
});
