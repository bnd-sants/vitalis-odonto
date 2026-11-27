import { describe, expect, it } from "vitest";
import type { Appointment, Patient, User } from "@/shared/types/domain";
import { ForbiddenError, ValidationError } from "@/shared/api/client";
import { createInMemoryEvolutionsRepository } from "@/features/clinical/evolutions/api/evolutions.repository";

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

const OTHER_PATIENT_APPT: Appointment = {
  id: "apt-other",
  clinic_id: "clinic-a",
  created_by: "rec-1",
  patient_id: "pat-other",
  dentist_id: "dent-1",
  chair_id: "chair-1",
  starts_at: "2026-11-22T12:00:00Z",
  ends_at: "2026-11-22T12:30:00Z",
  status: "em_atendimento",
  created_at: "2026-11-22T12:00:00Z",
  updated_at: "2026-11-22T12:00:00Z",
};

describe("InMemoryEvolutionsRepository (SOAP + adendo)", () => {
  it("ordena descendentemente e cria adendo sem mutar a evolução original", async () => {
    let clockMs = Date.parse("2026-11-22T10:00:00.000Z");
    const repo = createInMemoryEvolutionsRepository({
      initialEvolutions: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
      getAppointmentById: async (_actor, id) =>
        id === OTHER_PATIENT_APPT.id ? OTHER_PATIENT_APPT : null,
      nowProvider: () => {
        clockMs += 60_000;
        return new Date(clockMs);
      },
    });

    const original = await repo.createEvolution({ user: DENTIST }, PATIENT.id, {
      subjective: "Dor ao mastigar",
      objective: "Cárie oclusal 26",
      assessment: "Pulpite reversível",
      plan: "Restauração",
    });

    const addendum = await repo.createAddendum({ user: DENTIST }, PATIENT.id, original.id, {
      subjective: "Complemento de sensibilidade ao frio",
      objective: "Teste térmico positivo sem dor persistente",
      assessment: "Confirmada pulpite reversível",
      plan: "Forramento + restauração definitiva",
    });

    expect(addendum.supersedes_id).toBe(original.id);

    const timeline = await repo.listByPatient({ user: DENTIST }, PATIENT.id);
    expect(timeline).toHaveLength(2);
    expect(timeline[0]?.id).toBe(addendum.id);
    expect(timeline[1]?.id).toBe(original.id);
    expect(timeline[1]?.subjective).toBe("Dor ao mastigar");
  });

  it("valida appointment_id compatível e bloqueia recepcionista", async () => {
    const repo = createInMemoryEvolutionsRepository({
      initialEvolutions: [],
      getPatientById: async (actor, id) =>
        id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
      getAppointmentById: async (_actor, id) =>
        id === OTHER_PATIENT_APPT.id ? OTHER_PATIENT_APPT : null,
    });

    await expect(
      repo.createEvolution({ user: DENTIST }, PATIENT.id, {
        appointment_id: OTHER_PATIENT_APPT.id,
        subjective: "Relato",
        objective: "Exame",
        assessment: "Diagnóstico",
        plan: "Plano",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      repo.createEvolution({ user: RECEPTIONIST }, PATIENT.id, {
        subjective: "Relato",
        objective: "Exame",
        assessment: "Diagnóstico",
        plan: "Plano",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const original = await repo.createEvolution({ user: DENTIST }, PATIENT.id, {
      subjective: "Relato",
      objective: "Exame",
      assessment: "Diagnóstico",
      plan: "Plano",
    });
    await expect(
      repo.createAddendum({ user: DENTIST }, PATIENT.id, original.id, {
        appointment_id: OTHER_PATIENT_APPT.id,
        subjective: "Complemento",
        objective: "Exame 2",
        assessment: "Diagnóstico 2",
        plan: "Plano 2",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
