import { describe, expect, it } from "vitest";
import type { Appointment } from "@/shared/types/domain";
import {
  canRecordArrival,
  canTransitionAppointmentStatus,
  findScheduleConflict,
  intervalsOverlap,
  migrateLegacyAppointmentStatus,
} from "@/features/schedule/lib/schedule-rules";
import { localDateTimeToUtcIso } from "@/features/schedule/lib/schedule-time";

const DATE = "2026-11-23";

function makeAppt(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: "apt-1",
    clinic_id: "clinic-1",
    created_by: "user-rec",
    patient_id: "pat-1",
    dentist_id: "dent-1",
    chair_id: "chair-1",
    starts_at: localDateTimeToUtcIso(DATE, "09:00"),
    ends_at: localDateTimeToUtcIso(DATE, "09:30"),
    status: "agendado",
    created_at: "2026-11-22T10:00:00.000Z",
    updated_at: "2026-11-22T10:00:00.000Z",
    ...overrides,
  };
}

describe("schedule-rules (intervalos, conflitos, status e legado)", () => {
  it("permite intervalos adjacentes [09:00, 09:30) e [09:30, 10:00) sem overlap", () => {
    const firstStart = localDateTimeToUtcIso(DATE, "09:00");
    const firstEnd = localDateTimeToUtcIso(DATE, "09:30");
    const secondStart = localDateTimeToUtcIso(DATE, "09:30");
    const secondEnd = localDateTimeToUtcIso(DATE, "10:00");

    expect(intervalsOverlap(firstStart, firstEnd, secondStart, secondEnd)).toBe(false);
    expect(intervalsOverlap(secondStart, secondEnd, firstStart, firstEnd)).toBe(false);

    const existing = [makeAppt({ starts_at: firstStart, ends_at: firstEnd })];
    const result = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: secondStart,
        ends_at: secondEnd,
      },
      existing,
    );
    expect(result.hasConflict).toBe(false);
  });

  it("detecta overlap separadamente para dentista, cadeira e ambos", () => {
    const existing = [makeAppt()];
    const overlapStart = localDateTimeToUtcIso(DATE, "09:15");
    const overlapEnd = localDateTimeToUtcIso(DATE, "09:45");

    const dentistConflict = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-1",
        chair_id: "chair-2",
        starts_at: overlapStart,
        ends_at: overlapEnd,
      },
      existing,
    );
    expect(dentistConflict.hasConflict).toBe(true);
    expect(dentistConflict.conflictType).toBe("dentist");

    const chairConflict = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: overlapStart,
        ends_at: overlapEnd,
      },
      existing,
    );
    expect(chairConflict.hasConflict).toBe(true);
    expect(chairConflict.conflictType).toBe("chair");

    const bothConflict = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: overlapStart,
        ends_at: overlapEnd,
      },
      existing,
    );
    expect(bothConflict.hasConflict).toBe(true);
    expect(bothConflict.conflictType).toBe("both");

    const freeSlot = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-2",
        starts_at: overlapStart,
        ends_at: overlapEnd,
      },
      existing,
    );
    expect(freeSlot.hasConflict).toBe(false);
  });

  it("ignora cancelado/faltou e o próprio ID em remarcação", () => {
    const existing = [
      makeAppt({ id: "apt-cancel", status: "cancelado" }),
      makeAppt({
        id: "apt-miss",
        status: "faltou",
        starts_at: localDateTimeToUtcIso(DATE, "10:00"),
        ends_at: localDateTimeToUtcIso(DATE, "10:30"),
      }),
      makeAppt({
        id: "apt-self",
        status: "confirmado",
        starts_at: localDateTimeToUtcIso(DATE, "11:00"),
        ends_at: localDateTimeToUtcIso(DATE, "11:30"),
      }),
    ];

    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-1",
          chair_id: "chair-1",
          starts_at: localDateTimeToUtcIso(DATE, "09:00"),
          ends_at: localDateTimeToUtcIso(DATE, "09:30"),
        },
        existing,
      ).hasConflict,
    ).toBe(false);

    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-1",
          chair_id: "chair-1",
          starts_at: localDateTimeToUtcIso(DATE, "10:00"),
          ends_at: localDateTimeToUtcIso(DATE, "10:30"),
        },
        existing,
      ).hasConflict,
    ).toBe(false);

    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-1",
          chair_id: "chair-1",
          starts_at: localDateTimeToUtcIso(DATE, "11:00"),
          ends_at: localDateTimeToUtcIso(DATE, "11:45"),
          excludeAppointmentId: "apt-self",
        },
        existing,
      ).hasConflict,
    ).toBe(false);
  });

  it("aplica máquina de estados e chegada conforme AG-05", () => {
    expect(canTransitionAppointmentStatus("agendado", "confirmado")).toBe(true);
    expect(canTransitionAppointmentStatus("agendado", "faltou")).toBe(true);
    expect(canTransitionAppointmentStatus("agendado", "cancelado")).toBe(true);
    expect(canTransitionAppointmentStatus("agendado", "em_atendimento")).toBe(false);
    expect(canTransitionAppointmentStatus("agendado", "concluido")).toBe(false);

    expect(canTransitionAppointmentStatus("confirmado", "em_atendimento")).toBe(true);
    expect(canTransitionAppointmentStatus("confirmado", "faltou")).toBe(true);
    expect(canTransitionAppointmentStatus("confirmado", "cancelado")).toBe(true);

    expect(canTransitionAppointmentStatus("em_atendimento", "concluido")).toBe(true);
    expect(canTransitionAppointmentStatus("em_atendimento", "cancelado")).toBe(false);

    expect(canTransitionAppointmentStatus("concluido", "cancelado")).toBe(false);
    expect(canTransitionAppointmentStatus("cancelado", "confirmado")).toBe(false);
    expect(canTransitionAppointmentStatus("faltou", "agendado")).toBe(false);

    expect(canRecordArrival({ status: "agendado" })).toBe(true);
    expect(canRecordArrival({ status: "confirmado", arrived_at: "2026-11-23T12:00:00Z" })).toBe(
      false,
    );
  });

  it("migra todos os status legados conforme 02-refatoracao.md", () => {
    expect(migrateLegacyAppointmentStatus("pendente")).toEqual({ status: "agendado" });
    expect(migrateLegacyAppointmentStatus("confirmado")).toEqual({ status: "confirmado" });
    expect(migrateLegacyAppointmentStatus("check-in", "2026-11-23T11:50:00.000Z")).toEqual({
      status: "confirmado",
      arrived_at: "2026-11-23T11:50:00.000Z",
    });
    expect(migrateLegacyAppointmentStatus("em-atendimento")).toEqual({ status: "em_atendimento" });
    expect(migrateLegacyAppointmentStatus("concluido")).toEqual({ status: "concluido" });
    expect(migrateLegacyAppointmentStatus("falta")).toEqual({ status: "faltou" });
    expect(migrateLegacyAppointmentStatus("cancelado")).toEqual({ status: "cancelado" });
  });
});
