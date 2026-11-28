import type { Chair, ClinicFinancePolicy, ID, User } from "@/shared/types/domain";
import { ForbiddenError, REPOSITORY_MODE, ValidationError } from "@/shared/api/client";
import {
  sharedDemoCatalogStore,
  type CatalogProcedureRecord,
  type InMemoryDemoCatalogStore,
} from "@/shared/api/demo-catalog-store";
import {
  sharedDemoClinicConfigStore,
  type InMemoryDemoClinicConfigStore,
} from "@/shared/api/demo-clinic-config-store";
import {
  sharedDemoDirectoryStore,
  type InMemoryDemoDirectoryStore,
} from "@/shared/api/demo-directory-store";
import { hasPermission } from "@/features/auth";
import {
  catalogProcedureInputSchema,
  chairInputSchema,
  financePolicyInputSchema,
  userWriteInputSchema,
  type CatalogProcedureInput,
  type ChairWriteInput,
  type FinancePolicyInput,
  type UserWriteInput,
} from "@/features/settings/schemas/settings.schema";

export const SETTINGS_REPOSITORY_MODE = REPOSITORY_MODE;

export interface SettingsActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface SettingsRepository {
  listUsers(actor: SettingsActor): Promise<User[]>;
  createUser(actor: SettingsActor, input: UserWriteInput): Promise<User>;
  updateUser(actor: SettingsActor, userId: ID, input: UserWriteInput): Promise<User>;
  listChairs(actor: SettingsActor): Promise<Chair[]>;
  createChair(actor: SettingsActor, input: ChairWriteInput): Promise<Chair>;
  updateChair(actor: SettingsActor, chairId: ID, input: ChairWriteInput): Promise<Chair>;
  listCatalogProcedures(
    actor: SettingsActor,
    options?: { includeInactive?: boolean },
  ): Promise<CatalogProcedureRecord[]>;
  createCatalogProcedure(
    actor: SettingsActor,
    input: CatalogProcedureInput,
  ): Promise<CatalogProcedureRecord>;
  updateCatalogProcedure(
    actor: SettingsActor,
    procedureId: ID,
    input: CatalogProcedureInput,
  ): Promise<CatalogProcedureRecord>;
  getFinancePolicy(actor: SettingsActor): Promise<ClinicFinancePolicy>;
  updateFinancePolicy(
    actor: SettingsActor,
    input: FinancePolicyInput,
  ): Promise<ClinicFinancePolicy>;
}

export interface InMemorySettingsRepositoryOptions {
  directoryStore?: InMemoryDemoDirectoryStore;
  catalogStore?: InMemoryDemoCatalogStore;
  clinicConfigStore?: InMemoryDemoClinicConfigStore;
  nowProvider?: () => Date;
}

export class InMemorySettingsRepository implements SettingsRepository {
  private readonly directoryStore: InMemoryDemoDirectoryStore;
  private readonly catalogStore: InMemoryDemoCatalogStore;
  private readonly clinicConfigStore: InMemoryDemoClinicConfigStore;
  private readonly nowProvider: () => Date;

  constructor(options: InMemorySettingsRepositoryOptions = {}) {
    this.directoryStore = options.directoryStore ?? sharedDemoDirectoryStore;
    this.catalogStore = options.catalogStore ?? sharedDemoCatalogStore;
    this.clinicConfigStore = options.clinicConfigStore ?? sharedDemoClinicConfigStore;
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  private assertGestor(actor: SettingsActor): void {
    if (!hasPermission(actor.user, "settings:access")) {
      throw new ForbiddenError(
        "Apenas usuários com papel Gestor ativo acessam configurações da clínica.",
      );
    }
  }

  async listUsers(actor: SettingsActor): Promise<User[]> {
    this.assertGestor(actor);
    return this.directoryStore.listUsers(actor.user.clinic_id);
  }

  async createUser(actor: SettingsActor, input: UserWriteInput): Promise<User> {
    this.assertGestor(actor);
    const parsed = userWriteInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do usuário inválidos.");
    }
    return this.directoryStore.createUser(
      actor.user.clinic_id,
      parsed.data,
      this.nowProvider().toISOString(),
    );
  }

  async updateUser(actor: SettingsActor, userId: ID, input: UserWriteInput): Promise<User> {
    this.assertGestor(actor);
    const parsed = userWriteInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do usuário inválidos.");
    }
    return this.directoryStore.updateUser(
      actor.user.clinic_id,
      userId,
      parsed.data,
      this.nowProvider().toISOString(),
    );
  }

  async listChairs(actor: SettingsActor): Promise<Chair[]> {
    this.assertGestor(actor);
    return this.directoryStore.listChairs(actor.user.clinic_id);
  }

  async createChair(actor: SettingsActor, input: ChairWriteInput): Promise<Chair> {
    this.assertGestor(actor);
    const parsed = chairInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados da cadeira inválidos.");
    }
    return this.directoryStore.createChair(
      actor.user.clinic_id,
      parsed.data,
      this.nowProvider().toISOString(),
    );
  }

  async updateChair(actor: SettingsActor, chairId: ID, input: ChairWriteInput): Promise<Chair> {
    this.assertGestor(actor);
    const parsed = chairInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados da cadeira inválidos.");
    }
    return this.directoryStore.updateChair(
      actor.user.clinic_id,
      chairId,
      parsed.data,
      this.nowProvider().toISOString(),
    );
  }

  async listCatalogProcedures(
    actor: SettingsActor,
    options?: { includeInactive?: boolean },
  ): Promise<CatalogProcedureRecord[]> {
    this.assertGestor(actor);
    return this.catalogStore.listProcedures(
      actor.user.clinic_id,
      options?.includeInactive ?? false,
    );
  }

  async createCatalogProcedure(
    actor: SettingsActor,
    input: CatalogProcedureInput,
  ): Promise<CatalogProcedureRecord> {
    this.assertGestor(actor);
    const parsed = catalogProcedureInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do procedimento inválidos.",
      );
    }
    return this.catalogStore.createProcedure(actor.user.clinic_id, parsed.data);
  }

  async updateCatalogProcedure(
    actor: SettingsActor,
    procedureId: ID,
    input: CatalogProcedureInput,
  ): Promise<CatalogProcedureRecord> {
    this.assertGestor(actor);
    const parsed = catalogProcedureInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados do procedimento inválidos.",
      );
    }
    return this.catalogStore.updateProcedure(actor.user.clinic_id, procedureId, parsed.data);
  }

  async getFinancePolicy(actor: SettingsActor): Promise<ClinicFinancePolicy> {
    this.assertGestor(actor);
    return this.clinicConfigStore.getFinancePolicy(actor.user.clinic_id);
  }

  async updateFinancePolicy(
    actor: SettingsActor,
    input: FinancePolicyInput,
  ): Promise<ClinicFinancePolicy> {
    this.assertGestor(actor);
    const parsed = financePolicyInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados da política financeira inválidos.",
      );
    }
    return this.clinicConfigStore.updateFinancePolicy(
      actor.user.clinic_id,
      parsed.data,
      this.nowProvider().toISOString(),
    );
  }
}

export function createInMemorySettingsRepository(
  options?: InMemorySettingsRepositoryOptions,
): SettingsRepository {
  return new InMemorySettingsRepository(options);
}

export const settingsRepository: SettingsRepository = new InMemorySettingsRepository();
