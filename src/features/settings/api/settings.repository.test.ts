import { describe, expect, it } from "vitest";
import type { Chair, User } from "@/shared/types/domain";
import { ConflictError, ForbiddenError, ValidationError } from "@/shared/api/client";
import {
  MAX_ACTIVE_CHAIRS_V1,
  MIN_ACTIVE_CHAIRS_V1,
  createDemoDirectoryStore,
} from "@/shared/api/demo-directory-store";
import {
  createInMemorySettingsRepository,
  type SettingsActor,
} from "@/features/settings/api/settings.repository";

const NOW_ISO = "2026-11-27T14:00:00.000Z";

function makeFixtures() {
  const users: User[] = [
    {
      id: "user-gestor-a",
      clinic_id: "clinic-a",
      auth_id: "auth-gestor-a",
      full_name: "Carla Gestora",
      email: "carla@clinic-a.test",
      roles: ["gestor"],
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: "user-dentist-a",
      clinic_id: "clinic-a",
      auth_id: "auth-dentist-a",
      full_name: "Dra. Camila",
      email: "camila@clinic-a.test",
      roles: ["dentista"],
      cro: "CRO-PA 4120",
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: "user-rec-a",
      clinic_id: "clinic-a",
      auth_id: "auth-rec-a",
      full_name: "Ana Recepção",
      email: "ana@clinic-a.test",
      roles: ["recepcionista"],
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: "user-gestor-b",
      clinic_id: "clinic-b",
      auth_id: "auth-gestor-b",
      full_name: "Bruno Outra Clínica",
      email: "bruno@clinic-b.test",
      roles: ["gestor"],
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
  ];

  const chairs: Chair[] = [
    {
      id: "chair-a-1",
      clinic_id: "clinic-a",
      name: "Consultório 1",
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: "chair-a-2",
      clinic_id: "clinic-a",
      name: "Consultório 2",
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
    {
      id: "chair-b-1",
      clinic_id: "clinic-b",
      name: "Consultório B1",
      active: true,
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
    },
  ];

  const store = createDemoDirectoryStore(users, chairs);
  const repository = createInMemorySettingsRepository({
    directoryStore: store,
    nowProvider: () => new Date(NOW_ISO),
  });

  const gestorA: SettingsActor = { user: users[0] };
  const dentistA: SettingsActor = { user: users[1] };
  const recA: SettingsActor = { user: users[2] };
  const gestorB: SettingsActor = { user: users[3] };

  return { store, repository, gestorA, dentistA, recA, gestorB };
}

describe("InMemorySettingsRepository (P1-08)", () => {
  it("bloqueia recepcionista e dentista sem papel gestor e isola clínicas", async () => {
    const { repository, gestorA, dentistA, recA, gestorB } = makeFixtures();

    await expect(repository.listUsers(recA)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(repository.listChairs(dentistA)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      repository.createChair(recA, { name: "Consultório 3", active: true }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      repository.createUser(dentistA, {
        full_name: "Novo Membro",
        email: "novo@clinic-a.test",
        roles: ["recepcionista"],
        active: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const clinicAUsers = await repository.listUsers(gestorA);
    const clinicBUsers = await repository.listUsers(gestorB);
    expect(clinicAUsers.every((u) => u.clinic_id === "clinic-a")).toBe(true);
    expect(clinicBUsers.map((u) => u.id)).toEqual(["user-gestor-b"]);

    await expect(
      repository.updateChair(gestorB, "chair-a-1", { name: "Invasão", active: true }),
    ).rejects.toThrow();
    await expect(
      repository.updateUser(gestorB, "user-rec-a", {
        full_name: "Invasão",
        email: "ana@clinic-a.test",
        roles: ["recepcionista"],
        active: true,
      }),
    ).rejects.toThrow();
  });

  it(`respeita limites de ${MIN_ACTIVE_CHAIRS_V1} a ${MAX_ACTIVE_CHAIRS_V1} cadeiras ativas e nome único`, async () => {
    const { repository, gestorA } = makeFixtures();

    // Duplicidade de nome
    await expect(
      repository.createChair(gestorA, { name: "Consultório 1", active: true }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Cria a 3ª cadeira ativa (limite v1 = 3)
    const chair3 = await repository.createChair(gestorA, {
      name: "Consultório 3",
      active: true,
    });
    expect(chair3.active).toBe(true);

    // 4ª cadeira ativa deve falhar
    await expect(
      repository.createChair(gestorA, { name: "Consultório 4", active: true }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Mas cadeira inativa pode existir sem violar limite ativo
    const chair4Inactive = await repository.createChair(gestorA, {
      name: "Consultório Reserva",
      active: false,
    });
    expect(chair4Inactive.active).toBe(false);

    // Reativar a 4ª com 3 já ativas falha
    await expect(
      repository.updateChair(gestorA, chair4Inactive.id, {
        name: "Consultório Reserva",
        active: true,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Desativar 2 cadeiras deixando 1 ativa é permitido; desativar a última ativa falha
    await repository.updateChair(gestorA, "chair-a-1", { name: "Consultório 1", active: false });
    await repository.updateChair(gestorA, "chair-a-2", { name: "Consultório 2", active: false });

    await expect(
      repository.updateChair(gestorA, chair3.id, { name: "Consultório 3", active: false }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("exige CRO para dentista, impede e-mail duplicado e protege último gestor ativo", async () => {
    const { repository, gestorA, store } = makeFixtures();

    // Dentista sem CRO é bloqueado
    await expect(
      repository.createUser(gestorA, {
        full_name: "Dr. Sem CRO",
        email: "semcro@clinic-a.test",
        roles: ["dentista"],
        active: true,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // E-mail duplicado é bloqueado
    await expect(
      repository.createUser(gestorA, {
        full_name: "Duplicado",
        email: "CAMILA@clinic-a.test",
        roles: ["recepcionista"],
        active: true,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Não permite desativar ou remover papel gestor do último gestor ativo
    await expect(
      repository.updateUser(gestorA, "user-gestor-a", {
        full_name: "Carla Gestora",
        email: "carla@clinic-a.test",
        roles: ["gestor"],
        active: false,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      repository.updateUser(gestorA, "user-gestor-a", {
        full_name: "Carla Gestora",
        email: "carla@clinic-a.test",
        roles: ["recepcionista"],
        active: true,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Cria segundo dentista com CRO e verifica sincronização na store compartilhada
    const newDentist = await repository.createUser(gestorA, {
      full_name: "Dr. Lucas Mendes",
      email: "lucas@clinic-a.test",
      roles: ["dentista", "gestor"],
      cro: "CRO-PA 9988",
      active: true,
    });
    expect(newDentist.cro).toBe("CRO-PA 9988");
    expect(store.listUsers("clinic-a").map((user) => user.id)).toContain(newDentist.id);

    // Agora há 2 gestores ativos, então Carla pode ser desativada sem erro
    const deactivated = await repository.updateUser(gestorA, "user-gestor-a", {
      full_name: "Carla Gestora",
      email: "carla@clinic-a.test",
      roles: ["gestor"],
      active: false,
    });
    expect(deactivated.active).toBe(false);
  });

  it("valida e persiste turnover_minutes (higienização da cadeira) em criação e atualização", async () => {
    const { repository, gestorA, store } = makeFixtures();

    const created = await repository.createChair(gestorA, {
      name: "Consultório Cirurgia",
      active: true,
      turnover_minutes: 20,
    });
    expect(created.turnover_minutes).toBe(20);
    expect(store.listChairs("clinic-a").find((c) => c.id === created.id)?.turnover_minutes).toBe(
      20,
    );

    const updated = await repository.updateChair(gestorA, created.id, {
      name: "Consultório Cirurgia",
      active: true,
      turnover_minutes: 15,
    });
    expect(updated.turnover_minutes).toBe(15);

    // Valor fora da lista permitida (0, 10, 15, 20, 30) é rejeitado
    await expect(
      repository.updateChair(gestorA, created.id, {
        name: "Consultório Cirurgia",
        active: true,
        turnover_minutes: 12,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Quando omitido na criação, usa default 0
    const inactiveDefault = await repository.createChair(gestorA, {
      name: "Consultório Extra",
      active: false,
    });
    expect(inactiveDefault.turnover_minutes).toBe(0);
  });
});
