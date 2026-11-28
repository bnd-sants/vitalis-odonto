import { describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError, ValidationError } from "@/shared/api/client";
import { createInMemoryPatientsRepository } from "@/features/patients/api/patients.repository";

const actorClinicA = {
  userId: "user-a",
  clinicId: "clinic-a",
  roles: ["recepcionista"] as const,
  active: true,
};
const actorClinicB = {
  userId: "user-b",
  clinicId: "clinic-b",
  roles: ["recepcionista"] as const,
  active: true,
};

describe("InMemoryPatientsRepository", () => {
  it("isola pacientes por clinic_id (tenant)", async () => {
    const repo = createInMemoryPatientsRepository([]);

    const createdA = await repo.create(actorClinicA, {
      full_name: "Ana Costa",
      birth_date: "1990-02-20",
      phone_e164: "91987654321",
      cpf: "52998224725",
    });

    const listA = await repo.list(actorClinicA);
    const listB = await repo.list(actorClinicB);
    const crossGet = await repo.getById(actorClinicB, createdA.id);

    expect(listA).toHaveLength(1);
    expect(listB).toHaveLength(0);
    expect(crossGet).toBeNull();
  });

  it("impede CPF duplicado na mesma clínica e permite em clínica distinta", async () => {
    const repo = createInMemoryPatientsRepository([]);

    await repo.create(actorClinicA, {
      full_name: "Paciente Um",
      birth_date: "1990-02-20",
      phone_e164: "91987654321",
      cpf: "529.982.247-25",
    });

    await expect(
      repo.create(actorClinicA, {
        full_name: "Paciente Dois",
        birth_date: "1992-03-10",
        phone_e164: "91987654322",
        cpf: "52998224725",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const otherClinic = await repo.create(actorClinicB, {
      full_name: "Paciente Outra Clínica",
      birth_date: "1992-03-10",
      phone_e164: "91987654322",
      cpf: "52998224725",
    });
    expect(otherClinic.clinic_id).toBe("clinic-b");
  });

  it("aplica regra de responsável no servidor/repositório mesmo sem UI", async () => {
    const repo = createInMemoryPatientsRepository([]);

    await expect(
      repo.create(actorClinicA, {
        full_name: "Menor Sem Responsável",
        birth_date: "2018-07-01",
        phone_e164: "91987654321",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("busca por nome, CPF e telefone", async () => {
    const repo = createInMemoryPatientsRepository([]);

    await repo.create(actorClinicA, {
      full_name: "Beatriz Lima",
      birth_date: "1985-08-12",
      phone_e164: "91988887777",
      cpf: "71428793860",
    });

    expect(await repo.list(actorClinicA, { search: "beatriz" })).toHaveLength(1);
    expect(await repo.list(actorClinicA, { search: "714287" })).toHaveLength(1);
    expect(await repo.list(actorClinicA, { search: "98888" })).toHaveLength(1);
    expect(await repo.list(actorClinicA, { search: "inexistente" })).toHaveLength(0);
  });

  it("aplica RBAC e bloqueia usuário inativo ou sem papel permitido no adapter", async () => {
    const repo = createInMemoryPatientsRepository([]);

    await expect(
      repo.create(
        { userId: "inactive-1", clinicId: "clinic-a", roles: ["recepcionista"], active: false },
        { full_name: "Paciente Inativo", birth_date: "1990-01-01", phone_e164: "91988887777" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      repo.list({ userId: "no-role", clinicId: "clinic-a", roles: [], active: true }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const created = await repo.create(actorClinicA, {
      full_name: "Paciente Válido",
      birth_date: "1990-01-01",
      phone_e164: "91988887777",
    });

    await expect(
      repo.update(
        { userId: "dent-no-cro", clinicId: "clinic-a", roles: ["dentista"], active: true },
        created.id,
        { full_name: "Paciente Alterado", birth_date: "1990-01-01", phone_e164: "91988887777" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("inicia vazio e persiste/filtra etiquetas operacionais, notas rápidas, origem e próximo retorno", async () => {
    const repo = createInMemoryPatientsRepository();
    expect(await repo.list(actorClinicA)).toEqual([]);

    const created = await repo.create(actorClinicA, {
      full_name: "Juliana Martins",
      birth_date: "1993-06-14",
      phone_e164: "91981112222",
      tags: ["ortodontia", "prioridade"],
      quick_notes: "Prefere horários pela manhã",
      referral_source: "Instagram",
      next_recall_date: "2026-12-10",
    });

    await repo.create(actorClinicA, {
      full_name: "Ricardo Alves",
      birth_date: "1982-09-02",
      phone_e164: "91983334444",
      tags: ["implante_protese"],
    });

    expect(created.tags).toEqual(["ortodontia", "prioridade"]);
    expect(created.quick_notes).toBe("Prefere horários pela manhã");
    expect(created.referral_source).toBe("Instagram");
    expect(created.next_recall_date).toBe("2026-12-10");

    // Mutar o array retornado não deve corromper o estado interno do repositório
    created.tags?.push("retorno");
    const refetched = await repo.getById(actorClinicA, created.id);
    expect(refetched?.tags).toEqual(["ortodontia", "prioridade"]);

    const filteredOrtho = await repo.list(actorClinicA, { tag: "ortodontia" });
    expect(filteredOrtho.map((p) => p.full_name)).toEqual(["Juliana Martins"]);

    const filteredAll = await repo.list(actorClinicA, { tag: "all" });
    expect(filteredAll).toHaveLength(2);

    const updated = await repo.update(actorClinicA, created.id, {
      full_name: created.full_name,
      birth_date: created.birth_date,
      phone_e164: created.phone_e164,
      tags: ["retorno"],
      quick_notes: "Avisar na véspera",
      referral_source: "Indicação",
      next_recall_date: "2027-06-10",
    });
    expect(updated.tags).toEqual(["retorno"]);
    expect(updated.quick_notes).toBe("Avisar na véspera");
    expect(updated.referral_source).toBe("Indicação");
    expect(updated.next_recall_date).toBe("2027-06-10");

    const cleared = await repo.update(actorClinicA, created.id, {
      full_name: created.full_name,
      birth_date: created.birth_date,
      phone_e164: created.phone_e164,
      tags: [],
      quick_notes: "",
    });
    expect(cleared.tags).toBeUndefined();
    expect(cleared.quick_notes).toBeUndefined();
  });
});
