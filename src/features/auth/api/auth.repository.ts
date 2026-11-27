import type { Clinic, User, UserRole } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import {
  DEMO_CLINIC,
  DEMO_USERS,
  sharedDemoDirectoryStore,
} from "@/shared/api/demo-directory-store";

export { DEMO_CLINIC, DEMO_USERS };

export interface AuthSession {
  user: User;
  clinic: Clinic;
  mode: "demo";
}

export interface AuthRepository {
  getSession(): Promise<AuthSession | null>;
  loginWithEmail(email: string, password: string): Promise<AuthSession>;
  loginAsDemoUser(userId: string): Promise<AuthSession>;
  logout(): Promise<void>;
}

class InMemoryDemoAuthRepository implements AuthRepository {
  // In-memory demo session only; production requires backend Auth + HTTPS + RLS.
  private currentUserId: string | null = DEMO_USERS[0].id;

  async getSession(): Promise<AuthSession | null> {
    if (!this.currentUserId) {
      return null;
    }
    const user = sharedDemoDirectoryStore.findUserById(DEMO_CLINIC.id, this.currentUserId);
    if (!user || !user.active) {
      this.currentUserId = null;
      return null;
    }
    return { user, clinic: DEMO_CLINIC, mode: "demo" };
  }

  async loginWithEmail(email: string, password: string): Promise<AuthSession> {
    const user = sharedDemoDirectoryStore.findUserByEmail(DEMO_CLINIC.id, email);
    if (!user || !user.active || password.trim().length < 4) {
      throw new UnauthorizedError("Credenciais inválidas para o ambiente demo.");
    }
    this.currentUserId = user.id;
    return { user, clinic: DEMO_CLINIC, mode: "demo" };
  }

  async loginAsDemoUser(userId: string): Promise<AuthSession> {
    const user = sharedDemoDirectoryStore.findUserById(DEMO_CLINIC.id, userId);
    if (!user || !user.active) {
      throw new UnauthorizedError("Usuário demo não encontrado ou inativo.");
    }
    this.currentUserId = user.id;
    return { user, clinic: DEMO_CLINIC, mode: "demo" };
  }

  async logout(): Promise<void> {
    this.currentUserId = null;
  }
}

export const authRepository: AuthRepository = new InMemoryDemoAuthRepository();

export const ROLE_LABELS: Record<UserRole, string> = {
  dentista: "Dentista",
  recepcionista: "Recepcionista",
  gestor: "Gestor",
};
