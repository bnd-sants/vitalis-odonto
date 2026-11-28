import type { BasisPoints, Chair, Clinic, ID, User, UserRole } from "@/shared/types/domain";
import {
  ConflictError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";

export const DEMO_DIRECTORY_STORAGE_MODE = REPOSITORY_MODE;
export const MAX_ACTIVE_CHAIRS_V1 = 3;
export const MIN_ACTIVE_CHAIRS_V1 = 1;
export const ALLOWED_CHAIR_TURNOVER_MINUTES = [0, 10, 15, 20, 30] as const;

export const DEMO_CLINIC: Clinic = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Vitalis Odonto — Clínica Centro",
  timezone: "America/Sao_Paulo",
  created_at: "2026-01-10T12:00:00.000Z",
};

/** Fictitious demo users for local prototype authentication (no backend yet). */
export const DEMO_USERS: User[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    clinic_id: DEMO_CLINIC.id,
    auth_id: "demo-auth-01",
    full_name: "Dra. Camila Rocha",
    email: "camila.rocha@vitalis.demo",
    roles: ["dentista", "gestor"],
    cro: "CRO-PA 4120",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    clinic_id: DEMO_CLINIC.id,
    auth_id: "demo-auth-02",
    full_name: "Dr. Lucas Mendes",
    email: "lucas.mendes@vitalis.demo",
    roles: ["dentista"],
    cro: "CRO-PA 5388",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    clinic_id: DEMO_CLINIC.id,
    auth_id: "demo-auth-03",
    full_name: "Ana Paula Costa",
    email: "anapaula.costa@vitalis.demo",
    roles: ["recepcionista"],
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
];

export const DEMO_CHAIRS: Chair[] = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    clinic_id: DEMO_CLINIC.id,
    name: "Cadeira 01 — Clínica Geral",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "44444444-4444-4444-8444-444444444402",
    clinic_id: DEMO_CLINIC.id,
    name: "Cadeira 02 — Endodontia",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "44444444-4444-4444-8444-444444444403",
    clinic_id: DEMO_CLINIC.id,
    name: "Cadeira 03 — Odontopediatria",
    active: true,
    created_at: "2026-01-10T12:00:00.000Z",
    updated_at: "2026-01-10T12:00:00.000Z",
  },
];

function cloneUser(user: User): User {
  return { ...user, roles: [...user.roles] };
}

function cloneChair(chair: Chair): Chair {
  return { ...chair };
}

function generateUuid(prefix: string): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface DirectoryUserWriteInput {
  full_name: string;
  email: string;
  roles: UserRole[];
  cro?: string;
  commission_rate_bps?: BasisPoints;
  active: boolean;
}

export interface DirectoryChairWriteInput {
  name: string;
  active: boolean;
  turnover_minutes?: number;
}

/**
 * Shared DEMO-only in-memory directory for clinic users and dental chairs (`1–3` active chairs).
 * In production, replace with persistent PostgreSQL tables + RLS + server-side Auth.
 */
export class InMemoryDemoDirectoryStore {
  private users: User[];
  private chairs: Chair[];

  constructor(
    initialUsers: readonly User[] = DEMO_USERS,
    initialChairs: readonly Chair[] = DEMO_CHAIRS,
  ) {
    this.users = initialUsers.map(cloneUser);
    this.chairs = initialChairs.map(cloneChair);
  }

  listUsers(clinicId: ID): User[] {
    return this.users
      .filter((u) => u.clinic_id === clinicId)
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"))
      .map(cloneUser);
  }

  findUserById(clinicId: ID, userId: ID): User | null {
    const found = this.users.find((u) => u.clinic_id === clinicId && u.id === userId);
    return found ? cloneUser(found) : null;
  }

  findUserByEmail(clinicId: ID, email: string): User | null {
    const normalized = email.trim().toLowerCase();
    const found = this.users.find(
      (u) => u.clinic_id === clinicId && u.email.toLowerCase() === normalized,
    );
    return found ? cloneUser(found) : null;
  }

  createUser(clinicId: ID, input: DirectoryUserWriteInput, nowIso: string): User {
    const normalizedEmail = input.email.trim().toLowerCase();
    const duplicate = this.users.find(
      (u) => u.clinic_id === clinicId && u.email.toLowerCase() === normalizedEmail,
    );
    if (duplicate) {
      throw new ConflictError("Já existe um usuário cadastrado com este e-mail nesta clínica.");
    }

    const uniqueRoles = Array.from(new Set(input.roles));
    if (uniqueRoles.length === 0) {
      throw new ValidationError("Selecione ao menos um papel para o usuário.");
    }
    const cleanCro = input.cro?.trim() || undefined;
    if (uniqueRoles.includes("dentista") && !cleanCro) {
      throw new ValidationError("Usuários com papel Dentista devem possuir CRO válido.");
    }

    const commissionRateBps = input.commission_rate_bps ?? 0;
    if (
      !Number.isInteger(commissionRateBps) ||
      commissionRateBps < 0 ||
      commissionRateBps > 10000
    ) {
      throw new ValidationError("Percentual de comissão inválido (0% a 100%).");
    }

    const created: User = {
      id: generateUuid("usr"),
      clinic_id: clinicId,
      auth_id: generateUuid("demo-auth"),
      full_name: input.full_name.trim(),
      email: normalizedEmail,
      roles: uniqueRoles,
      cro: cleanCro,
      commission_rate_bps: uniqueRoles.includes("dentista") ? commissionRateBps : 0,
      active: input.active,
      created_at: nowIso,
      updated_at: nowIso,
    };
    this.users.push(cloneUser(created));
    return cloneUser(created);
  }

  updateUser(clinicId: ID, userId: ID, input: DirectoryUserWriteInput, nowIso: string): User {
    const idx = this.users.findIndex((u) => u.clinic_id === clinicId && u.id === userId);
    if (idx === -1) {
      throw new NotFoundError("Usuário não encontrado nesta clínica.");
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const duplicate = this.users.find(
      (u) =>
        u.clinic_id === clinicId && u.id !== userId && u.email.toLowerCase() === normalizedEmail,
    );
    if (duplicate) {
      throw new ConflictError("Outro usuário desta clínica já utiliza este e-mail.");
    }

    const uniqueRoles = Array.from(new Set(input.roles));
    if (uniqueRoles.length === 0) {
      throw new ValidationError("Selecione ao menos um papel para o usuário.");
    }
    const cleanCro = input.cro?.trim() || undefined;
    if (uniqueRoles.includes("dentista") && !cleanCro) {
      throw new ValidationError("Usuários com papel Dentista devem possuir CRO válido.");
    }

    const current = this.users[idx];
    const wasActiveGestor = current.active && current.roles.includes("gestor");
    const staysActiveGestor = input.active && uniqueRoles.includes("gestor");
    if (wasActiveGestor && !staysActiveGestor) {
      const otherActiveGestors = this.users.filter(
        (u) =>
          u.clinic_id === clinicId && u.id !== userId && u.active && u.roles.includes("gestor"),
      );
      if (otherActiveGestors.length === 0) {
        throw new ValidationError("A clínica deve manter ao menos um Gestor ativo.");
      }
    }

    const commissionRateBps = input.commission_rate_bps ?? current.commission_rate_bps ?? 0;
    if (
      !Number.isInteger(commissionRateBps) ||
      commissionRateBps < 0 ||
      commissionRateBps > 10000
    ) {
      throw new ValidationError("Percentual de comissão inválido (0% a 100%).");
    }

    const updated: User = {
      ...current,
      full_name: input.full_name.trim(),
      email: normalizedEmail,
      roles: uniqueRoles,
      cro: cleanCro,
      commission_rate_bps: uniqueRoles.includes("dentista") ? commissionRateBps : 0,
      active: input.active,
      updated_at: nowIso,
    };
    this.users[idx] = cloneUser(updated);
    return cloneUser(updated);
  }

  listChairs(clinicId: ID): Chair[] {
    return this.chairs
      .filter((c) => c.clinic_id === clinicId)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map(cloneChair);
  }

  createChair(clinicId: ID, input: DirectoryChairWriteInput, nowIso: string): Chair {
    const cleanName = input.name.trim();
    const duplicate = this.chairs.find(
      (c) => c.clinic_id === clinicId && c.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictError("Já existe uma cadeira com este nome nesta clínica.");
    }

    if (input.active) {
      const activeCount = this.chairs.filter((c) => c.clinic_id === clinicId && c.active).length;
      if (activeCount >= MAX_ACTIVE_CHAIRS_V1) {
        throw new ValidationError(
          `A v1 comporta no máximo ${MAX_ACTIVE_CHAIRS_V1} cadeiras ativas por clínica.`,
        );
      }
    }

    const turnoverMinutes = input.turnover_minutes ?? 0;
    if (
      !ALLOWED_CHAIR_TURNOVER_MINUTES.includes(
        turnoverMinutes as (typeof ALLOWED_CHAIR_TURNOVER_MINUTES)[number],
      )
    ) {
      throw new ValidationError(
        "Tempo de higienização da cadeira deve ser 0, 10, 15, 20 ou 30 minutos.",
      );
    }

    const created: Chair = {
      id: generateUuid("chair"),
      clinic_id: clinicId,
      name: cleanName,
      active: input.active,
      turnover_minutes: turnoverMinutes,
      created_at: nowIso,
      updated_at: nowIso,
    };
    this.chairs.push(cloneChair(created));
    return cloneChair(created);
  }

  updateChair(clinicId: ID, chairId: ID, input: DirectoryChairWriteInput, nowIso: string): Chair {
    const idx = this.chairs.findIndex((c) => c.clinic_id === clinicId && c.id === chairId);
    if (idx === -1) {
      throw new NotFoundError("Cadeira não encontrada nesta clínica.");
    }

    const cleanName = input.name.trim();
    const duplicate = this.chairs.find(
      (c) =>
        c.clinic_id === clinicId &&
        c.id !== chairId &&
        c.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictError("Outra cadeira desta clínica já possui este nome.");
    }

    const current = this.chairs[idx];
    if (!current.active && input.active) {
      const activeCount = this.chairs.filter((c) => c.clinic_id === clinicId && c.active).length;
      if (activeCount >= MAX_ACTIVE_CHAIRS_V1) {
        throw new ValidationError(
          `A v1 comporta no máximo ${MAX_ACTIVE_CHAIRS_V1} cadeiras ativas por clínica.`,
        );
      }
    }
    if (current.active && !input.active) {
      const remainingActive = this.chairs.filter(
        (c) => c.clinic_id === clinicId && c.id !== chairId && c.active,
      ).length;
      if (remainingActive < MIN_ACTIVE_CHAIRS_V1) {
        throw new ValidationError("A clínica deve manter ao menos 1 cadeira ativa.");
      }
    }

    const turnoverMinutes = input.turnover_minutes ?? current.turnover_minutes ?? 0;
    if (
      !ALLOWED_CHAIR_TURNOVER_MINUTES.includes(
        turnoverMinutes as (typeof ALLOWED_CHAIR_TURNOVER_MINUTES)[number],
      )
    ) {
      throw new ValidationError(
        "Tempo de higienização da cadeira deve ser 0, 10, 15, 20 ou 30 minutos.",
      );
    }

    const updated: Chair = {
      ...current,
      name: cleanName,
      active: input.active,
      turnover_minutes: turnoverMinutes,
      updated_at: nowIso,
    };
    this.chairs[idx] = cloneChair(updated);
    return cloneChair(updated);
  }
}

export function createDemoDirectoryStore(
  initialUsers: readonly User[] = DEMO_USERS,
  initialChairs: readonly Chair[] = DEMO_CHAIRS,
): InMemoryDemoDirectoryStore {
  return new InMemoryDemoDirectoryStore(initialUsers, initialChairs);
}

export const sharedDemoDirectoryStore = new InMemoryDemoDirectoryStore();
