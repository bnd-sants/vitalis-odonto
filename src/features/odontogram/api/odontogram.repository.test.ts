import { describe, expect, it } from "vitest";
import type { Patient, User } from "@/shared/types/domain";
import { ForbiddenError, ValidationError } from "@/shared/api/client";
import { createInMemoryOdontogramRepository } from "@/features/odontogram/api/odontogram.repository";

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

function makeRepo() {
  return createInMemoryOdontogramRepository({
    initialRecords: [],
    getPatientById: async (actor, id) =>
      id === PATIENT.id && actor.user.clinic_id === PATIENT.clinic_id ? PATIENT : null,
    nowProvider: () => new Date("2026-11-22T12:00:00.000Z"),
  });
}

describe("InMemoryOdontogramRepository", () => {
  it("rejeita acesso clínico da recepcionista", async () => {
    const repo = makeRepo();
    await expect(repo.listRecords({ user: RECEPTIONIST }, PATIENT.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      repo.addRecord({ user: RECEPTIONIST }, PATIENT.id, {
        tooth_fdi: "16",
        whole_tooth: true,
        faces: [],
        state: "ausente",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejeita FDI inexistentes e escopos inválidos", async () => {
    const repo = makeRepo();
    for (const invalidFdi of ["56", "86", "19"]) {
      await expect(
        repo.addRecord({ user: DENTIST }, PATIENT.id, {
          tooth_fdi: invalidFdi,
          whole_tooth: true,
          faces: [],
          state: "ausente",
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    }

    await expect(
      repo.addRecord({ user: DENTIST }, PATIENT.id, {
        tooth_fdi: "16",
        whole_tooth: true,
        faces: [],
        state: "cariado",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("mantém coexistência canal + restauração, encerra com ended_at e adiciona ao plano sem apagar diagnóstico", async () => {
    const repo = makeRepo();

    const canal = await repo.addRecord({ user: DENTIST }, PATIENT.id, {
      tooth_fdi: "16",
      whole_tooth: true,
      faces: [],
      state: "canal_endodontia",
    });

    const rest = await repo.addRecord({ user: DENTIST }, PATIENT.id, {
      tooth_fdi: "16",
      whole_tooth: false,
      faces: ["O/I"],
      state: "restaurado",
    });

    expect(rest.closedIds).toHaveLength(0);
    const activeBeforePlan = (await repo.listRecords({ user: DENTIST }, PATIENT.id)).filter(
      (r) => r.active,
    );
    expect(activeBeforePlan).toHaveLength(2);

    const planned = await repo.addPreliminaryPlanItem({ user: DENTIST }, PATIENT.id, {
      odontogram_record_id: rest.created.id,
      tooth_fdi: "16",
      faces: ["O/I"],
      source_state: "restaurado",
    });

    expect(planned.odontogram_record_id).toBe(rest.created.id);
    expect(planned.tooth_fdi).toBe("16");
    expect(planned.faces).toEqual(["O/I"]);

    // Diagnóstico permanece ativo após enviar ao plano
    const afterPlan = await repo.listRecords({ user: DENTIST }, PATIENT.id);
    expect(afterPlan.filter((r) => r.active)).toHaveLength(2);

    // Encerramento preserva histórico com ended_at
    const closedCanal = await repo.closeRecord({ user: DENTIST }, PATIENT.id, canal.created.id);
    expect(closedCanal.active).toBe(false);
    expect(closedCanal.ended_at).toBe("2026-11-22T12:00:00.000Z");
    expect(await repo.listRecords({ user: DENTIST }, PATIENT.id)).toHaveLength(2);

    // Leitura pontual e consumo do preliminar após importação no plano
    expect((await repo.getRecordById({ user: DENTIST }, PATIENT.id, rest.created.id))?.id).toBe(
      rest.created.id,
    );
    expect(
      await repo.consumePreliminaryPlanItems({ user: DENTIST }, PATIENT.id, {
        recordIds: [rest.created.id],
      }),
    ).toBe(1);
    expect(await repo.listPreliminaryPlanItems({ user: DENTIST }, PATIENT.id)).toHaveLength(0);
  });
});
