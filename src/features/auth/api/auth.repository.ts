import type { Clinic, User, UserRole } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";

export interface AuthSession {
  user: User;
  clinic: Clinic;
  mode: "demo";
}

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

export interface AuthRepository {
  getSession(): Promise<AuthSession | null>;
  loginWithEmail(email: string, password: string): Promise<AuthSession>;
  loginAsDemoUser(userId: string): Promise<AuthSession>;
  logout(): Promise<void>;
}

class InMemoryDemoAuthRepository implements AuthRepository {
  // In-memory demo session only; production requires backend Auth + HTTPS + RLS.
  private currentSession: AuthSession | null = {
    user: DEMO_USERS[0],
    clinic: DEMO_CLINIC,
    mode: "demo",
  };

  async getSession(): Promise<AuthSession | null> {
    return this.currentSession;
  }

  async loginWithEmail(email: string, password: string): Promise<AuthSession> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = DEMO_USERS.find((u) => u.email.toLowerCase() === normalizedEmail && u.active);
    if (!user || password.trim().length < 4) {
      throw new UnauthorizedError("Credenciais inválidas para o ambiente demo.");
    }
    this.currentSession = { user, clinic: DEMO_CLINIC, mode: "demo" };
    return this.currentSession;
  }

  async loginAsDemoUser(userId: string): Promise<AuthSession> {
    const user = DEMO_USERS.find((u) => u.id === userId && u.active);
    if (!user) {
      throw new UnauthorizedError("Usuário demo não encontrado ou inativo.");
    }
    this.currentSession = { user, clinic: DEMO_CLINIC, mode: "demo" };
    return this.currentSession;
  }

  async logout(): Promise<void> {
    this.currentSession = null;
  }
}

export const authRepository: AuthRepository = new InMemoryDemoAuthRepository();

export const ROLE_LABELS: Record<UserRole, string> = {
  dentista: "Dentista",
  recepcionista: "Recepcionista",
  gestor: "Gestor",
};
