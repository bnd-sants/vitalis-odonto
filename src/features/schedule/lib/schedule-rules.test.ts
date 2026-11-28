import { describe, expect, it } from "vitest";
import type { Appointment, Chair, ScheduleBlock, User } from "@/shared/types/domain";
import {
  canRecordArrival,
  canTransitionAppointmentStatus,
  expandScheduleBlocksForRange,
  findNextAvailableSlots,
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

  it("expande bloqueios únicos, diários e semanais ignorando inativos", () => {
    const makeBlock = (overrides: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
      id: "blk-1",
      clinic_id: "clinic-1",
      created_by: "user-rec",
      title: "Almoço",
      starts_at: localDateTimeToUtcIso("2026-11-23", "12:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "13:00"),
      recurrence: "none",
      color_tone: "slate",
      active: true,
      created_at: "2026-11-22T10:00:00.000Z",
      updated_at: "2026-11-22T10:00:00.000Z",
      ...overrides,
    });

    const blocks: ScheduleBlock[] = [
      makeBlock({ id: "blk-once", recurrence: "none", title: "Evento único" }),
      makeBlock({
        id: "blk-daily",
        recurrence: "daily",
        recurrence_until: "2026-11-25",
        title: "Almoço diário",
      }),
      makeBlock({
        id: "blk-weekly",
        recurrence: "weekly",
        starts_at: localDateTimeToUtcIso("2026-11-23", "17:00"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "18:00"),
        recurrence_until: "2026-12-07",
        title: "Reunião semanal",
      }),
      makeBlock({ id: "blk-inactive", active: false, title: "Desativado" }),
    ];

    const expanded = expandScheduleBlocksForRange(blocks, "2026-11-23", "2026-12-02");
    expect(expanded.filter((o) => o.blockId === "blk-once").map((o) => o.date)).toEqual([
      "2026-11-23",
    ]);
    expect(expanded.filter((o) => o.blockId === "blk-daily").map((o) => o.date)).toEqual([
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
    ]);
    expect(expanded.filter((o) => o.blockId === "blk-weekly").map((o) => o.date)).toEqual([
      "2026-11-23",
      "2026-11-30",
    ]);
    expect(expanded.some((o) => o.blockId === "blk-inactive")).toBe(false);
  });

  it("detecta conflitos com bloqueios por clínica inteira, dentista e cadeira", () => {
    const clinicBlock: ScheduleBlock = {
      id: "blk-clinic",
      clinic_id: "clinic-1",
      created_by: "user-rec",
      title: "Almoço clínica",
      starts_at: localDateTimeToUtcIso(DATE, "12:00"),
      ends_at: localDateTimeToUtcIso(DATE, "13:00"),
      recurrence: "daily",
      color_tone: "amber",
      active: true,
      created_at: "2026-11-22T10:00:00.000Z",
      updated_at: "2026-11-22T10:00:00.000Z",
    };
    const dentistBlock: ScheduleBlock = {
      ...clinicBlock,
      id: "blk-dentist",
      dentist_id: "dent-1",
      title: "Curso Dra. Camila",
      starts_at: localDateTimeToUtcIso(DATE, "14:00"),
      ends_at: localDateTimeToUtcIso(DATE, "15:00"),
      recurrence: "none",
    };
    const chairBlock: ScheduleBlock = {
      ...clinicBlock,
      id: "blk-chair",
      chair_id: "chair-2",
      title: "Manutenção Cadeira 2",
      starts_at: localDateTimeToUtcIso(DATE, "16:00"),
      ends_at: localDateTimeToUtcIso(DATE, "17:00"),
      recurrence: "none",
    };

    const blocks = [clinicBlock, dentistBlock, chairBlock];

    // Clínica inteira em dia seguinte (recorrente diário) bloqueia qualquer dentista/cadeira
    const clinicConflict = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-2",
        starts_at: localDateTimeToUtcIso("2026-11-24", "12:15"),
        ends_at: localDateTimeToUtcIso("2026-11-24", "12:45"),
      },
      [],
      { blocks },
    );
    expect(clinicConflict.hasConflict).toBe(true);
    expect(clinicConflict.conflictType).toBe("block");
    expect(clinicConflict.blockConflicts[0]?.title).toBe("Almoço clínica");

    // Bloqueio de dentista não bloqueia outro dentista
    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-1",
          chair_id: "chair-1",
          starts_at: localDateTimeToUtcIso(DATE, "14:00"),
          ends_at: localDateTimeToUtcIso(DATE, "14:30"),
        },
        [],
        { blocks },
      ).hasConflict,
    ).toBe(true);
    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-2",
          chair_id: "chair-1",
          starts_at: localDateTimeToUtcIso(DATE, "14:00"),
          ends_at: localDateTimeToUtcIso(DATE, "14:30"),
        },
        [],
        { blocks },
      ).hasConflict,
    ).toBe(false);

    // Bloqueio de cadeira bloqueia apenas a cadeira selecionada
    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-2",
          chair_id: "chair-2",
          starts_at: localDateTimeToUtcIso(DATE, "16:15"),
          ends_at: localDateTimeToUtcIso(DATE, "16:45"),
        },
        [],
        { blocks },
      ).hasConflict,
    ).toBe(true);
    expect(
      findScheduleConflict(
        {
          clinic_id: "clinic-1",
          dentist_id: "dent-2",
          chair_id: "chair-1",
          starts_at: localDateTimeToUtcIso(DATE, "16:15"),
          ends_at: localDateTimeToUtcIso(DATE, "16:45"),
        },
        [],
        { blocks },
      ).hasConflict,
    ).toBe(false);
  });

  it("aplica turnover exclusivo na cadeira liberando o dentista para outra cadeira", () => {
    const existing = [
      makeAppt({
        id: "apt-base",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso(DATE, "09:00"),
        ends_at: localDateTimeToUtcIso(DATE, "09:30"),
      }),
    ];
    const chairTurnoverById = new Map<string, number>([
      ["chair-1", 15],
      ["chair-2", 0],
    ]);

    // Mesmo dentista em outra cadeira imediatamente às 09:30: SEM conflito
    const sameDentistOtherChair = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-1",
        chair_id: "chair-2",
        starts_at: localDateTimeToUtcIso(DATE, "09:30"),
        ends_at: localDateTimeToUtcIso(DATE, "10:00"),
      },
      existing,
      { chairTurnoverById },
    );
    expect(sameDentistOtherChair.hasConflict).toBe(false);

    // Outro dentista na mesma cadeira às 09:30 (durante higienização até 09:45): CONFLITO
    const chairInTurnover = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso(DATE, "09:30"),
        ends_at: localDateTimeToUtcIso(DATE, "10:00"),
      },
      existing,
      { chairTurnoverById },
    );
    expect(chairInTurnover.hasConflict).toBe(true);
    expect(chairInTurnover.conflictType).toBe("chair");
    expect(chairInTurnover.message).toMatch(/higienização/i);

    // Após o término da higienização (09:45): SEM conflito
    const afterTurnover = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso(DATE, "09:45"),
        ends_at: localDateTimeToUtcIso(DATE, "10:15"),
      },
      existing,
      { chairTurnoverById },
    );
    expect(afterTurnover.hasConflict).toBe(false);

    // Agendamento ANTES da consulta existente cujo turnover invade 09:00: CONFLITO
    const beforeIntoTurnover = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso(DATE, "08:30"),
        ends_at: localDateTimeToUtcIso(DATE, "09:00"),
      },
      existing,
      { chairTurnoverById },
    );
    expect(beforeIntoTurnover.hasConflict).toBe(true);
    expect(beforeIntoTurnover.conflictType).toBe("chair");

    // 08:15–08:45 + 15m turnover = 09:00: SEM conflito
    const beforeClear = findScheduleConflict(
      {
        clinic_id: "clinic-1",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso(DATE, "08:15"),
        ends_at: localDateTimeToUtcIso(DATE, "08:45"),
      },
      existing,
      { chairTurnoverById },
    );
    expect(beforeClear.hasConflict).toBe(false);
  });

  it("sugere até 5 próximos horários livres respeitando consultas, bloqueios e turnover", () => {
    const dentists: Pick<User, "id" | "clinic_id" | "active" | "roles" | "cro">[] = [
      { id: "dent-1", clinic_id: "clinic-1", active: true, roles: ["dentista"], cro: "CRO-1" },
    ];
    const chairs: Pick<Chair, "id" | "clinic_id" | "active" | "turnover_minutes">[] = [
      { id: "chair-1", clinic_id: "clinic-1", active: true, turnover_minutes: 15 },
    ];
    const appointments: Appointment[] = [
      makeAppt({
        id: "apt-0900",
        starts_at: localDateTimeToUtcIso(DATE, "09:00"),
        ends_at: localDateTimeToUtcIso(DATE, "09:30"),
      }),
    ];
    const blocks: ScheduleBlock[] = [
      {
        id: "blk-1000",
        clinic_id: "clinic-1",
        created_by: "user-rec",
        title: "Reunião",
        starts_at: localDateTimeToUtcIso(DATE, "10:00"),
        ends_at: localDateTimeToUtcIso(DATE, "11:00"),
        recurrence: "none",
        color_tone: "blue",
        active: true,
        created_at: "2026-11-22T10:00:00.000Z",
        updated_at: "2026-11-22T10:00:00.000Z",
      },
    ];

    // A partir de 09:00, para 30 min:
    // - 09:00..09:30 ocupado + 15m turnover = cadeira ocupada até 09:45
    // - 09:45..10:15 invade bloco 10:00..11:00
    // - 11:00..11:30 é o primeiro livre!
    const slots = findNextAvailableSlots({
      clinicId: "clinic-1",
      fromDate: DATE,
      minStartAt: localDateTimeToUtcIso(DATE, "09:00"),
      durationMin: 30,
      dentists,
      chairs,
      appointments,
      blocks,
      maxResults: 5,
    });

    expect(slots).toHaveLength(5);
    expect(slots.map((s) => s.startTime)).toEqual(["11:00", "11:15", "11:30", "11:45", "12:00"]);

    // Para 15 min, 09:45..10:00 cabe exatamente entre o fim da higienização (09:45) e o bloco (10:00)!
    const shortSlots = findNextAvailableSlots({
      clinicId: "clinic-1",
      fromDate: DATE,
      minStartAt: localDateTimeToUtcIso(DATE, "09:00"),
      durationMin: 15,
      dentists,
      chairs,
      appointments,
      blocks,
      maxResults: 2,
    });
    expect(shortSlots.map((s) => s.startTime)).toEqual(["09:45", "11:00"]);
  });
});
