import { describe, expect, it } from "vitest";
import type { Chair, Patient, User } from "@/shared/types/domain";
import { ConflictError, ForbiddenError, ValidationError } from "@/shared/api/client";
import { createInMemoryScheduleRepository } from "@/features/schedule/api/schedule.repository";
import { localDateTimeToUtcIso } from "@/features/schedule/lib/schedule-time";

const CLINIC_A = "clinic-a";
const CLINIC_B = "clinic-b";

const USERS: User[] = [
  {
    id: "rec-a",
    clinic_id: CLINIC_A,
    auth_id: "auth-rec",
    full_name: "Ana Recepção",
    email: "ana@a.demo",
    roles: ["recepcionista"],
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "dent-1",
    clinic_id: CLINIC_A,
    auth_id: "auth-d1",
    full_name: "Dra. Camila",
    email: "camila@a.demo",
    roles: ["dentista"],
    cro: "CRO-PA 4120",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "dent-2",
    clinic_id: CLINIC_A,
    auth_id: "auth-d2",
    full_name: "Dr. Lucas",
    email: "lucas@a.demo",
    roles: ["dentista"],
    cro: "CRO-PA 5388",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "dent-nocro",
    clinic_id: CLINIC_A,
    auth_id: "auth-d3",
    full_name: "Sem CRO",
    email: "nocro@a.demo",
    roles: ["dentista"],
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "rec-b",
    clinic_id: CLINIC_B,
    auth_id: "auth-b",
    full_name: "Recepção B",
    email: "rec@b.demo",
    roles: ["recepcionista"],
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

const CHAIRS: Chair[] = [
  {
    id: "chair-1",
    clinic_id: CLINIC_A,
    name: "Cadeira 1",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "chair-2",
    clinic_id: CLINIC_A,
    name: "Cadeira 2",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "chair-inactive",
    clinic_id: CLINIC_A,
    name: "Cadeira Inativa",
    active: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

const PATIENTS: Patient[] = [
  {
    id: "pat-1",
    clinic_id: CLINIC_A,
    created_by: "rec-a",
    full_name: "Mariana Nunes",
    birth_date: "1991-04-18",
    phone_e164: "+5591900000001",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "pat-2",
    clinic_id: CLINIC_A,
    created_by: "rec-a",
    full_name: "Carlos Tavares",
    birth_date: "1978-11-02",
    phone_e164: "+5591900000004",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "pat-b",
    clinic_id: CLINIC_B,
    created_by: "rec-b",
    full_name: "Paciente Outra Clínica",
    birth_date: "1988-01-01",
    phone_e164: "+5591900000099",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

function createRepo(nowIso = "2026-11-23T15:00:00.000Z", delayMs = 0) {
  return createInMemoryScheduleRepository({
    initialAppointments: [],
    chairs: CHAIRS,
    users: USERS,
    getPatientById: async (actor, patientId) =>
      PATIENTS.find((p) => p.id === patientId && p.clinic_id === actor.user.clinic_id) ?? null,
    nowProvider: () => new Date(nowIso),
    simulatedAsyncDelayMs: delayMs,
  });
}

describe("InMemoryScheduleRepository (autoridade, concorrência e RBAC)", () => {
  const actorRec = { user: USERS[0] };
  const actorDent1 = { user: USERS[1] };
  const actorRecB = { user: USERS[4] };

  it("garante exclusão mútua sob concorrência para dentista e para cadeira", async () => {
    const repo = createRepo("2026-11-23T12:00:00.000Z", 15);
    const startsAt = localDateTimeToUtcIso("2026-11-23", "09:00");
    const endsAt = localDateTimeToUtcIso("2026-11-23", "09:30");

    // Mesma cadeira, dentistas diferentes, disparados em paralelo
    const chairRace = await Promise.allSettled([
      repo.createAppointment(actorRec, {
        patient_id: "pat-1",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: startsAt,
        ends_at: endsAt,
      }),
      repo.createAppointment(actorRec, {
        patient_id: "pat-2",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: startsAt,
        ends_at: endsAt,
      }),
    ]);

    const chairFulfilled = chairRace.filter((r) => r.status === "fulfilled");
    const chairRejected = chairRace.filter((r) => r.status === "rejected");
    expect(chairFulfilled).toHaveLength(1);
    expect(chairRejected).toHaveLength(1);
    if (chairRejected[0]?.status === "rejected") {
      expect(chairRejected[0].reason).toBeInstanceOf(ConflictError);
    }

    // Mesmo dentista vencedor em outra cadeira no mesmo horário também falha
    const winningDentist =
      chairFulfilled[0]?.status === "fulfilled" ? chairFulfilled[0].value.dentist_id : "dent-1";
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-2",
        dentist_id: winningDentist,
        chair_id: "chair-2",
        starts_at: startsAt,
        ends_at: endsAt,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Horário adjacente em paralelo funciona sem conflito
    const adjResults = await Promise.allSettled([
      repo.createAppointment(actorRec, {
        patient_id: "pat-2",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso("2026-11-23", "09:30"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "10:00"),
      }),
    ]);
    expect(adjResults[0]?.status).toBe("fulfilled");
  });

  it("valida mesma clínica, dentista com CRO, cadeira ativa e intervalo válido", async () => {
    const repo = createRepo();
    const startsAt = localDateTimeToUtcIso("2026-11-23", "10:00");
    const endsAt = localDateTimeToUtcIso("2026-11-23", "10:30");

    // Paciente de outra clínica
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-b",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: startsAt,
        ends_at: endsAt,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Dentista sem CRO
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-1",
        dentist_id: "dent-nocro",
        chair_id: "chair-1",
        starts_at: startsAt,
        ends_at: endsAt,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Cadeira inativa
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-1",
        dentist_id: "dent-1",
        chair_id: "chair-inactive",
        starts_at: startsAt,
        ends_at: endsAt,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Intervalo invertido ou fora de passos de 15 min
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-1",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: endsAt,
        ends_at: startsAt,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-1",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso("2026-11-23", "10:00"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "10:20"),
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("executa fluxo de status, chegada, conclusão futura proibida e histórico preservado", async () => {
    // Agora = 15:00 local (18:00Z); consulta 14:00 local é passada, consulta 16:00 é futura
    const nowIso = localDateTimeToUtcIso("2026-11-23", "15:00");
    const repo = createRepo(nowIso);

    const pastApt = await repo.createAppointment(actorRec, {
      patient_id: "pat-1",
      dentist_id: "dent-1",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso("2026-11-23", "14:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "14:30"),
    });

    // Chegada em agendado promove a confirmado + arrived_at sem criar status extra
    const arrived = await repo.recordArrival(actorRec, pastApt.id);
    expect(arrived.status).toBe("confirmado");
    expect(arrived.arrived_at).toBe(nowIso);

    const started = await repo.transitionStatus(actorDent1, pastApt.id, "em_atendimento");
    expect(started.status).toBe("em_atendimento");

    const finished = await repo.transitionStatus(actorDent1, pastApt.id, "concluido");
    expect(finished.status).toBe("concluido");

    // Consulta futura não pode ser concluída
    const futureApt = await repo.createAppointment(actorRec, {
      patient_id: "pat-2",
      dentist_id: "dent-1",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso("2026-11-23", "16:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "16:30"),
    });
    await repo.transitionStatus(actorRec, futureApt.id, "confirmado");
    await repo.transitionStatus(actorDent1, futureApt.id, "em_atendimento");
    await expect(
      repo.transitionStatus(actorDent1, futureApt.id, "concluido"),
    ).rejects.toBeInstanceOf(ValidationError);

    // Cancelar libera horário e preserva histórico na listagem
    const toCancel = await repo.createAppointment(actorRec, {
      patient_id: "pat-1",
      dentist_id: "dent-2",
      chair_id: "chair-2",
      starts_at: localDateTimeToUtcIso("2026-11-23", "17:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "17:30"),
    });
    const cancelled = await repo.transitionStatus(actorRec, toCancel.id, "cancelado");
    expect(cancelled.status).toBe("cancelado");

    const rebooked = await repo.createAppointment(actorRec, {
      patient_id: "pat-2",
      dentist_id: "dent-2",
      chair_id: "chair-2",
      starts_at: localDateTimeToUtcIso("2026-11-23", "17:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "17:30"),
    });
    expect(rebooked.status).toBe("agendado");

    const allClinicA = await repo.listAppointments(actorRec);
    expect(allClinicA.some((a) => a.id === toCancel.id && a.status === "cancelado")).toBe(true);
    expect(await repo.listAppointments(actorRecB)).toHaveLength(0);
  });

  it("aplica RBAC por dentista e não confirma ao abrir WhatsApp", async () => {
    const repo = createRepo();
    const aptDent2 = await repo.createAppointment(actorRec, {
      patient_id: "pat-1",
      dentist_id: "dent-2",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso("2026-11-23", "11:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "11:30"),
    });

    // Dentista 1 não pode gerenciar atendimento do Dentista 2
    await expect(
      repo.createAppointment(actorDent1, {
        patient_id: "pat-2",
        dentist_id: "dent-2",
        chair_id: "chair-2",
        starts_at: localDateTimeToUtcIso("2026-11-23", "12:00"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "12:30"),
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      repo.transitionStatus(actorDent1, aptDent2.id, "confirmado"),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Abrir link do WhatsApp registra apenas whatsapp_clicked_at, mantendo status agendado
    const clicked = await repo.markWhatsAppClicked(actorRec, aptDent2.id);
    expect(clicked.whatsapp_clicked_at).toBeDefined();
    expect(clicked.status).toBe("agendado");
  });

  it("gerencia bloqueios de horário com soft delete, recorrência, conflito, RBAC e isolamento", async () => {
    const repo = createRepo();

    // Inicia sem bloqueios fictícios
    expect(await repo.listBlocks(actorRec)).toEqual([]);

    // Cria bloqueio recorrente semanal da clínica inteira (segunda-feira 12:00–13:00)
    const block = await repo.createBlock(actorRec, {
      title: "Almoço da clínica",
      starts_at: localDateTimeToUtcIso("2026-11-23", "12:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "13:00"),
      recurrence: "weekly",
      color_tone: "amber",
    });
    expect(block.active).toBe(true);
    expect(block.clinic_id).toBe(CLINIC_A);

    // Aparece na semana seguinte e está isolado de outra clínica
    const nextMondayBlocks = await repo.listBlocks(actorRec, {
      fromDate: "2026-11-30",
      toDate: "2026-11-30",
    });
    expect(nextMondayBlocks.map((b) => b.id)).toEqual([block.id]);
    expect(await repo.listBlocks(actorRecB)).toEqual([]);

    // Impede agendamento no horário bloqueado na semana seguinte
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-1",
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso("2026-11-30", "12:15"),
        ends_at: localDateTimeToUtcIso("2026-11-30", "12:45"),
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // RBAC: dentista não pode criar bloqueio da clínica inteira nem desativar bloqueio da clínica
    await expect(
      repo.createBlock(actorDent1, {
        title: "Tentativa clínica",
        starts_at: localDateTimeToUtcIso("2026-11-23", "14:00"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "15:00"),
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(repo.deactivateBlock(actorDent1, block.id)).rejects.toBeInstanceOf(ForbiddenError);

    // Dentista pode criar e desativar bloqueio na própria agenda
    const ownBlock = await repo.createBlock(actorDent1, {
      title: "Congresso Dra. Camila",
      dentist_id: "dent-1",
      starts_at: localDateTimeToUtcIso("2026-11-24", "08:00"),
      ends_at: localDateTimeToUtcIso("2026-11-24", "10:00"),
      recurrence: "none",
      color_tone: "blue",
    });
    const ownDeactivated = await repo.deactivateBlock(actorDent1, ownBlock.id);
    expect(ownDeactivated.active).toBe(false);

    // Soft delete preserva histórico e libera o horário para agendamento
    const deactivated = await repo.deactivateBlock(actorRec, block.id);
    expect(deactivated.active).toBe(false);
    expect(await repo.listBlocks(actorRec)).toEqual([]);
    const withInactive = await repo.listBlocks(actorRec, { includeInactive: true });
    expect(withInactive.some((b) => b.id === block.id && b.active === false)).toBe(true);

    const bookedAfterDeactivate = await repo.createAppointment(actorRec, {
      patient_id: "pat-1",
      dentist_id: "dent-1",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso("2026-11-30", "12:15"),
      ends_at: localDateTimeToUtcIso("2026-11-30", "12:45"),
    });
    expect(bookedAfterDeactivate.status).toBe("agendado");

    // Valida intervalo inválido
    await expect(
      repo.createBlock(actorRec, {
        title: "Inválido",
        starts_at: localDateTimeToUtcIso("2026-11-23", "15:00"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "14:00"),
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("aplica turnover real da cadeira em createAppointment e rescheduleAppointment", async () => {
    const chairsWithTurnover: Chair[] = CHAIRS.map((c) =>
      c.id === "chair-1" ? { ...c, turnover_minutes: 15 } : c,
    );
    const repo = createInMemoryScheduleRepository({
      initialAppointments: [],
      chairs: chairsWithTurnover,
      users: USERS,
      getPatientById: async (actor, patientId) =>
        PATIENTS.find((p) => p.id === patientId && p.clinic_id === actor.user.clinic_id) ?? null,
      nowProvider: () => new Date("2026-11-23T12:00:00.000Z"),
    });

    await repo.createAppointment(actorRec, {
      patient_id: "pat-1",
      dentist_id: "dent-1",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso("2026-11-23", "09:00"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "09:30"),
    });

    // Mesmo dentista na Cadeira 2 às 09:30 funciona (turnover é exclusivo da Cadeira 1)
    const otherChairApt = await repo.createAppointment(actorRec, {
      patient_id: "pat-2",
      dentist_id: "dent-1",
      chair_id: "chair-2",
      starts_at: localDateTimeToUtcIso("2026-11-23", "09:30"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "10:00"),
    });
    expect(otherChairApt.chair_id).toBe("chair-2");

    // Outro dentista na Cadeira 1 às 09:30 falha por higienização até 09:45
    await expect(
      repo.createAppointment(actorRec, {
        patient_id: "pat-2",
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso("2026-11-23", "09:30"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "10:00"),
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Às 09:45 na Cadeira 1 funciona
    const afterTurnoverApt = await repo.createAppointment(actorRec, {
      patient_id: "pat-2",
      dentist_id: "dent-2",
      chair_id: "chair-1",
      starts_at: localDateTimeToUtcIso("2026-11-23", "09:45"),
      ends_at: localDateTimeToUtcIso("2026-11-23", "10:15"),
    });
    expect(afterTurnoverApt.chair_id).toBe("chair-1");

    // Remarcar para invadir a higienização (09:30 na Cadeira 1) também falha
    await expect(
      repo.rescheduleAppointment(actorRec, afterTurnoverApt.id, {
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: localDateTimeToUtcIso("2026-11-23", "09:30"),
        ends_at: localDateTimeToUtcIso("2026-11-23", "10:00"),
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
