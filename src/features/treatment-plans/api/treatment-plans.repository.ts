import type {
  Cents,
  ClinicalEvolution,
  ID,
  OdontogramRecord,
  Patient,
  ToothCondition,
  ToothFDI,
  ToothFace,
  Transaction,
  TreatmentItem,
  TreatmentPlan,
  User,
} from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import {
  sharedDemoCatalogStore,
  type InMemoryDemoCatalogStore,
} from "@/shared/api/demo-catalog-store";
import {
  sharedDemoClinicConfigStore,
  type InMemoryDemoClinicConfigStore,
} from "@/shared/api/demo-clinic-config-store";
import {
  createDemoPlansStore,
  sharedDemoPlansStore,
  type InMemoryDemoPlansStore,
} from "@/shared/api/demo-plans-store";
import {
  createDemoTransactionsStore,
  sharedDemoTransactionsStore,
  type InMemoryDemoTransactionsStore,
} from "@/shared/api/demo-transactions-store";
import { toCents } from "@/shared/lib/money";
import { getTodayLocalDate } from "@/shared/lib/date";
import { hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import { evolutionsRepository } from "@/features/clinical";
import { getConditionScopeRequirement, odontogramRepository } from "@/features/odontogram";
import {
  addMonthsToLocalDate,
  buildInstallments,
  calculateDiscountBps,
  calculateTotals,
  canEditPlan,
  canTransitionItemStatus,
  derivePlanStatusAfterItemChange,
  exceedsDiscountAuditThreshold,
  formatBpsToPercent,
  selectNextSchedulableItems,
  type BudgetTotals,
  type PlannedInstallment,
  type SchedulableTreatmentItem,
} from "@/features/treatment-plans/lib/budget-rules";
import {
  approvePlanInputSchema,
  draftPlanUpdateSchema,
  updateItemStatusInputSchema,
  type ApprovePlanInput,
  type DraftItemInput,
  type DraftPlanUpdateInput,
  type UpdateItemStatusInput,
} from "@/features/treatment-plans/schemas/treatment-plan.schema";

export interface TreatmentPlanActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface TreatmentPlanWithDetails {
  plan: TreatmentPlan;
  items: TreatmentItem[];
  transactions: Transaction[];
}

export interface ApprovePlanResult extends TreatmentPlanWithDetails {
  remainingDraftPlan?: TreatmentPlanWithDetails;
}

export interface CreateDraftPlanInput {
  title?: string;
  comparison_group_id?: ID;
  items?: DraftItemInput[];
  discount_cents?: Cents;
  discount_reason?: string;
  valid_until?: string;
}

export interface TreatmentPlansRepository {
  listClinicPlans(actor: TreatmentPlanActor): Promise<TreatmentPlanWithDetails[]>;
  listPlansByPatient(actor: TreatmentPlanActor, patientId: ID): Promise<TreatmentPlanWithDetails[]>;
  getPlanById(actor: TreatmentPlanActor, planId: ID): Promise<TreatmentPlanWithDetails | null>;
  listPendingItemsForPatient(
    actor: TreatmentPlanActor,
    patientId: ID,
  ): Promise<SchedulableTreatmentItem[]>;
  createDraftPlan(
    actor: TreatmentPlanActor,
    patientId: ID,
    input?: CreateDraftPlanInput,
  ): Promise<TreatmentPlanWithDetails>;
  updateDraftPlan(
    actor: TreatmentPlanActor,
    planId: ID,
    input: DraftPlanUpdateInput,
  ): Promise<TreatmentPlanWithDetails>;
  createRevisionDraft(
    actor: TreatmentPlanActor,
    sourcePlanId: ID,
  ): Promise<TreatmentPlanWithDetails>;
  createAlternativeOption(
    actor: TreatmentPlanActor,
    sourcePlanId: ID,
    title?: string,
  ): Promise<TreatmentPlanWithDetails>;
  approvePlan(
    actor: TreatmentPlanActor,
    planId: ID,
    input: ApprovePlanInput,
  ): Promise<ApprovePlanResult>;
  updateItemStatus(
    actor: TreatmentPlanActor,
    planId: ID,
    itemId: ID,
    input: UpdateItemStatusInput,
  ): Promise<TreatmentPlanWithDetails>;
}

function generateUuid(prefix: string): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function formatComparisonOptionTitle(existingCount: number): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (existingCount >= 0 && existingCount < letters.length) {
    return `Opção ${letters[existingCount]}`;
  }
  return `Opção ${existingCount + 1}`;
}

export interface OdontogramCompletionUpdate {
  tooth_fdi: ToothFDI;
  whole_tooth: boolean;
  faces: ToothFace[];
  state: ToothCondition;
  notes?: string;
}

export interface InMemoryTreatmentPlansRepositoryOptions {
  initialPlans?: TreatmentPlan[];
  initialItems?: TreatmentItem[];
  initialTransactions?: Transaction[];
  plansStore?: InMemoryDemoPlansStore;
  transactionsStore?: InMemoryDemoTransactionsStore;
  catalogStore?: InMemoryDemoCatalogStore;
  clinicConfigStore?: InMemoryDemoClinicConfigStore;
  getPatientById?: (actor: TreatmentPlanActor, patientId: ID) => Promise<Patient | null>;
  listEvolutionsByPatient?: (
    actor: TreatmentPlanActor,
    patientId: ID,
  ) => Promise<ClinicalEvolution[]>;
  getOdontogramRecordById?: (
    actor: TreatmentPlanActor,
    patientId: ID,
    recordId: ID,
  ) => Promise<OdontogramRecord | null>;
  consumePreliminaryPlanItems?: (
    actor: TreatmentPlanActor,
    patientId: ID,
    recordIds: readonly ID[],
  ) => Promise<number | void>;
  applyOdontogramCompletion?: (
    actor: TreatmentPlanActor,
    patientId: ID,
    update: OdontogramCompletionUpdate,
  ) => Promise<unknown>;
  nowProvider?: () => Date;
  simulatedAsyncDelayMs?: number;
}

interface ApprovalIdempotencyRecord {
  planId: ID;
  remainingDraftPlanId?: ID;
}

export class InMemoryTreatmentPlansRepository implements TreatmentPlansRepository {
  private readonly plansStore: InMemoryDemoPlansStore;
  private readonly transactionsStore: InMemoryDemoTransactionsStore;
  private readonly catalogStore: InMemoryDemoCatalogStore;
  private readonly clinicConfigStore: InMemoryDemoClinicConfigStore;
  private readonly approvalIdempotencyKeys = new Map<string, ApprovalIdempotencyRecord>();
  private readonly clinicLocks = new Map<ID, Promise<void>>();
  private readonly getPatientById: (
    actor: TreatmentPlanActor,
    patientId: ID,
  ) => Promise<Patient | null>;
  private readonly listEvolutionsByPatient: (
    actor: TreatmentPlanActor,
    patientId: ID,
  ) => Promise<ClinicalEvolution[]>;
  private readonly getOdontogramRecordById: (
    actor: TreatmentPlanActor,
    patientId: ID,
    recordId: ID,
  ) => Promise<OdontogramRecord | null>;
  private readonly consumePreliminaryPlanItems: (
    actor: TreatmentPlanActor,
    patientId: ID,
    recordIds: readonly ID[],
  ) => Promise<number | void>;
  private readonly applyOdontogramCompletion: (
    actor: TreatmentPlanActor,
    patientId: ID,
    update: OdontogramCompletionUpdate,
  ) => Promise<unknown>;
  private readonly nowProvider: () => Date;
  private readonly simulatedAsyncDelayMs: number;

  constructor(options: InMemoryTreatmentPlansRepositoryOptions = {}) {
    this.plansStore =
      options.plansStore ??
      (options.initialPlans !== undefined || options.initialItems !== undefined
        ? createDemoPlansStore(options.initialPlans ?? [], options.initialItems ?? [])
        : sharedDemoPlansStore);
    this.transactionsStore =
      options.transactionsStore ??
      (options.initialTransactions !== undefined
        ? createDemoTransactionsStore(options.initialTransactions)
        : sharedDemoTransactionsStore);
    this.catalogStore = options.catalogStore ?? sharedDemoCatalogStore;
    this.clinicConfigStore = options.clinicConfigStore ?? sharedDemoClinicConfigStore;
    this.getPatientById =
      options.getPatientById ??
      ((actor, patientId) =>
        patientsRepository.getById(
          {
            userId: actor.user.id,
            clinicId: actor.user.clinic_id,
            roles: actor.user.roles,
            cro: actor.user.cro,
            active: actor.user.active,
          },
          patientId,
        ));
    this.listEvolutionsByPatient =
      options.listEvolutionsByPatient ??
      ((actor, patientId) => evolutionsRepository.listByPatient({ user: actor.user }, patientId));
    this.getOdontogramRecordById =
      options.getOdontogramRecordById ??
      ((actor, patientId, recordId) =>
        odontogramRepository.getRecordById({ user: actor.user }, patientId, recordId));
    this.consumePreliminaryPlanItems =
      options.consumePreliminaryPlanItems ??
      ((actor, patientId, recordIds) =>
        odontogramRepository.consumePreliminaryPlanItems({ user: actor.user }, patientId, {
          recordIds,
        }));
    this.applyOdontogramCompletion =
      options.applyOdontogramCompletion ??
      ((actor, patientId, update) =>
        odontogramRepository.addRecord({ user: actor.user }, patientId, update));
    this.nowProvider = options.nowProvider ?? (() => new Date());
    this.simulatedAsyncDelayMs = options.simulatedAsyncDelayMs ?? 0;
  }

  private async withClinicTransaction<T>(clinicId: ID, task: () => Promise<T>): Promise<T> {
    const previous = this.clinicLocks.get(clinicId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => gate);
    this.clinicLocks.set(clinicId, chained);

    await previous;
    try {
      if (this.simulatedAsyncDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.simulatedAsyncDelayMs));
      }
      return await task();
    } finally {
      release();
      if (this.clinicLocks.get(clinicId) === chained) {
        this.clinicLocks.delete(clinicId);
      }
    }
  }

  private assertRead(actor: TreatmentPlanActor): void {
    if (!hasPermission(actor.user, "plans:read")) {
      throw new ForbiddenError("Usuário sem permissão para visualizar planos de tratamento.");
    }
  }

  private assertWrite(actor: TreatmentPlanActor): void {
    if (!hasPermission(actor.user, "plans:write")) {
      throw new ForbiddenError(
        "Apenas dentista ativo com CRO pode editar, aprovar ou concluir planos clínicos.",
      );
    }
  }

  /**
   * Enforce clinic discount audit threshold using pure integer arithmetic.
   * Requires `discount_reason` (>= 5 trimmed chars) when `discount_cents * 10000 > subtotal_cents * threshold_bps`.
   */
  private assertDiscountAuditPolicy(
    clinicId: ID,
    subtotalCents: Cents,
    discountCents: Cents,
    discountReason?: string,
  ): string | undefined {
    const trimmedReason = discountReason?.trim() || undefined;
    if (discountCents === 0) {
      return undefined;
    }

    const policy = this.clinicConfigStore.getFinancePolicy(clinicId);
    if (
      exceedsDiscountAuditThreshold(
        subtotalCents,
        discountCents,
        policy.discount_audit_threshold_bps,
      )
    ) {
      if (!trimmedReason || trimmedReason.length < 5) {
        const discountPct = formatBpsToPercent(calculateDiscountBps(subtotalCents, discountCents));
        const thresholdPct = formatBpsToPercent(policy.discount_audit_threshold_bps);
        throw new ValidationError(
          `Desconto de ${discountPct} excede o teto auditável da clínica (${thresholdPct}). Informe uma justificativa com ao menos 5 caracteres.`,
        );
      }
    }

    return trimmedReason;
  }

  /** Resolve immutable cost & prosthesis-lab snapshots for a treatment item. */
  private resolveItemCatalogSnapshot(
    clinicId: ID,
    procedureCode: string,
    explicitUnitCostCents?: Cents,
    explicitTriggersProsthesisLab?: boolean,
    previousItem?: TreatmentItem,
  ): { unit_cost_cents: Cents; triggers_prosthesis_lab: boolean } {
    const sameProcedureAsPrevious =
      previousItem &&
      previousItem.procedure_code.trim().toUpperCase() === procedureCode.trim().toUpperCase();
    const catalogProc = this.catalogStore.findByCode(clinicId, procedureCode);

    const unit_cost_cents =
      explicitUnitCostCents ??
      (sameProcedureAsPrevious ? previousItem.unit_cost_cents : undefined) ??
      catalogProc?.cost_cents ??
      toCents(0);

    const triggers_prosthesis_lab =
      explicitTriggersProsthesisLab ??
      (sameProcedureAsPrevious ? previousItem.triggers_prosthesis_lab : undefined) ??
      catalogProc?.triggers_prosthesis_lab ??
      false;

    return { unit_cost_cents, triggers_prosthesis_lab };
  }

  /** Validate odontogram_record_id tenant/patient/tooth/faces integrity before saving items (P1-03). */
  private async validateDraftItemsOrigin(
    actor: TreatmentPlanActor,
    patientId: ID,
    items: readonly {
      odontogram_record_id?: string;
      tooth_fdi?: ToothFDI;
      faces: readonly ToothFace[];
    }[],
  ): Promise<ID[]> {
    const recordIdsToConsume: ID[] = [];
    const clinicId = actor.user.clinic_id;

    for (const item of items) {
      const recordId = item.odontogram_record_id?.trim();
      if (!recordId) {
        continue;
      }
      const record = await this.getOdontogramRecordById(actor, patientId, recordId);
      if (!record || record.clinic_id !== clinicId || record.patient_id !== patientId) {
        throw new NotFoundError(
          "Achado do odontograma vinculado não encontrado para este paciente ou clínica.",
        );
      }
      if (item.tooth_fdi !== record.tooth_fdi) {
        throw new ValidationError(
          "O dente do procedimento deve coincidir com o achado do odontograma vinculado.",
        );
      }
      if (!record.whole_tooth) {
        const recordFaceSet = new Set(record.faces);
        if (item.faces.length === 0 || item.faces.some((face) => !recordFaceSet.has(face))) {
          throw new ValidationError(
            "As faces informadas no item devem corresponder ao achado do odontograma vinculado.",
          );
        }
      } else if (item.faces.length > 0) {
        throw new ValidationError(
          "Achado de dente inteiro no odontograma não aceita faces divergentes no item.",
        );
      }
      recordIdsToConsume.push(record.id);
    }

    return recordIdsToConsume;
  }

  private assembleDetails(plan: TreatmentPlan): TreatmentPlanWithDetails {
    const planItems = this.plansStore.listItemsByPlan(plan.clinic_id, plan.id);
    const planTransactions = this.transactionsStore.listByPlan(plan.clinic_id, plan.id);

    return {
      plan: { ...plan },
      items: planItems,
      transactions: planTransactions,
    };
  }

  async listClinicPlans(actor: TreatmentPlanActor): Promise<TreatmentPlanWithDetails[]> {
    this.assertRead(actor);
    const plans = this.plansStore
      .listPlans(actor.user.clinic_id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return plans.map((plan) => this.assembleDetails(plan));
  }

  async listPlansByPatient(
    actor: TreatmentPlanActor,
    patientId: ID,
  ): Promise<TreatmentPlanWithDetails[]> {
    this.assertRead(actor);
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    return this.plansStore
      .listPlansByPatient(actor.user.clinic_id, patientId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((p) => this.assembleDetails(p));
  }

  async getPlanById(
    actor: TreatmentPlanActor,
    planId: ID,
  ): Promise<TreatmentPlanWithDetails | null> {
    this.assertRead(actor);
    const plan = this.plansStore.findPlanById(actor.user.clinic_id, planId);
    return plan ? this.assembleDetails(plan) : null;
  }

  async listPendingItemsForPatient(
    actor: TreatmentPlanActor,
    patientId: ID,
  ): Promise<SchedulableTreatmentItem[]> {
    const plans = await this.listPlansByPatient(actor, patientId);
    return selectNextSchedulableItems(plans);
  }

  async createDraftPlan(
    actor: TreatmentPlanActor,
    patientId: ID,
    input: CreateDraftPlanInput = {},
  ): Promise<TreatmentPlanWithDetails> {
    this.assertWrite(actor);

    const parsed = draftPlanUpdateSchema.safeParse({
      title: input.title,
      comparison_group_id: input.comparison_group_id,
      items: input.items ?? [],
      discount_cents: input.discount_cents ?? toCents(0),
      discount_reason: input.discount_reason,
      valid_until: input.valid_until,
    });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados de rascunho inválidos.");
    }

    const clinicId = actor.user.clinic_id;
    return this.withClinicTransaction(clinicId, async () => {
      const patient = await this.getPatientById(actor, patientId);
      if (!patient || patient.clinic_id !== clinicId) {
        throw new NotFoundError("Paciente não encontrado nesta clínica.");
      }

      let totals: BudgetTotals;
      try {
        totals = calculateTotals(parsed.data.items, parsed.data.discount_cents);
      } catch (err) {
        throw new ValidationError(err instanceof Error ? err.message : "Totais inválidos.");
      }

      const validatedDiscountReason = this.assertDiscountAuditPolicy(
        clinicId,
        totals.subtotal_cents,
        totals.discount_cents,
        parsed.data.discount_reason,
      );

      const consumedRecordIds = await this.validateDraftItemsOrigin(
        actor,
        patientId,
        parsed.data.items,
      );

      const nowIso = this.nowProvider().toISOString();
      const planId = generateUuid("plan");
      const createdPlan: TreatmentPlan = {
        id: planId,
        clinic_id: clinicId,
        patient_id: patientId,
        dentist_id: actor.user.id,
        created_by: actor.user.id,
        title: parsed.data.title,
        comparison_group_id: parsed.data.comparison_group_id,
        status: "rascunho",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        discount_reason: validatedDiscountReason,
        total_cents: totals.total_cents,
        valid_until:
          parsed.data.valid_until ?? addMonthsToLocalDate(getTodayLocalDate(this.nowProvider()), 1),
        created_at: nowIso,
        updated_at: nowIso,
      };

      const createdItems: TreatmentItem[] = parsed.data.items.map((itemInput) => {
        const snapshot = this.resolveItemCatalogSnapshot(
          clinicId,
          itemInput.procedure_code,
          itemInput.unit_cost_cents,
          itemInput.triggers_prosthesis_lab,
        );
        return {
          id: generateUuid("item"),
          clinic_id: clinicId,
          treatment_plan_id: planId,
          odontogram_record_id: itemInput.odontogram_record_id,
          procedure_code: itemInput.procedure_code,
          procedure_name: itemInput.procedure_name,
          tooth_fdi: itemInput.tooth_fdi,
          faces: [...itemInput.faces],
          quantity: itemInput.quantity,
          unit_price_cents: itemInput.unit_price_cents,
          unit_cost_cents: snapshot.unit_cost_cents,
          triggers_prosthesis_lab: snapshot.triggers_prosthesis_lab,
          status: "planejado",
          created_at: nowIso,
        };
      });

      this.plansStore.upsertPlan(createdPlan);
      this.plansStore.replacePlanItems(clinicId, planId, createdItems);

      if (consumedRecordIds.length > 0) {
        await this.consumePreliminaryPlanItems(actor, patientId, consumedRecordIds);
      }

      return this.assembleDetails(createdPlan);
    });
  }

  async updateDraftPlan(
    actor: TreatmentPlanActor,
    planId: ID,
    input: DraftPlanUpdateInput,
  ): Promise<TreatmentPlanWithDetails> {
    this.assertWrite(actor);

    const parsed = draftPlanUpdateSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do orçamento inválidos.");
    }

    const clinicId = actor.user.clinic_id;
    return this.withClinicTransaction(clinicId, async () => {
      const currentPlan = this.plansStore.findPlanById(clinicId, planId);
      if (!currentPlan) {
        throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
      }

      if (!canEditPlan(currentPlan.status)) {
        throw new ValidationError(
          "Somente planos em rascunho podem ser editados. Crie uma revisão para alterar.",
        );
      }

      let totals: BudgetTotals;
      try {
        totals = calculateTotals(parsed.data.items, parsed.data.discount_cents);
      } catch (err) {
        throw new ValidationError(err instanceof Error ? err.message : "Totais inválidos.");
      }

      const validatedDiscountReason = this.assertDiscountAuditPolicy(
        clinicId,
        totals.subtotal_cents,
        totals.discount_cents,
        parsed.data.discount_reason,
      );

      const consumedRecordIds = await this.validateDraftItemsOrigin(
        actor,
        currentPlan.patient_id,
        parsed.data.items,
      );

      const nowIso = this.nowProvider().toISOString();
      const updatedPlan: TreatmentPlan = {
        ...currentPlan,
        title: input.title !== undefined ? parsed.data.title : currentPlan.title,
        comparison_group_id:
          input.comparison_group_id !== undefined
            ? parsed.data.comparison_group_id
            : currentPlan.comparison_group_id,
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        discount_reason: validatedDiscountReason,
        total_cents: totals.total_cents,
        valid_until: parsed.data.valid_until,
        updated_at: nowIso,
      };

      const existingItems = this.plansStore.listItemsByPlan(clinicId, planId);
      const existingById = new Map(existingItems.map((i) => [i.id, i]));

      const nextItems: TreatmentItem[] = parsed.data.items.map((itemInput) => {
        const previous = itemInput.id ? existingById.get(itemInput.id) : undefined;
        const snapshot = this.resolveItemCatalogSnapshot(
          clinicId,
          itemInput.procedure_code,
          itemInput.unit_cost_cents,
          itemInput.triggers_prosthesis_lab,
          previous,
        );
        return {
          id: previous?.id ?? generateUuid("item"),
          clinic_id: clinicId,
          treatment_plan_id: planId,
          odontogram_record_id: itemInput.odontogram_record_id,
          procedure_code: itemInput.procedure_code,
          procedure_name: itemInput.procedure_name,
          tooth_fdi: itemInput.tooth_fdi,
          faces: [...itemInput.faces],
          quantity: itemInput.quantity,
          unit_price_cents: itemInput.unit_price_cents,
          unit_cost_cents: snapshot.unit_cost_cents,
          triggers_prosthesis_lab: snapshot.triggers_prosthesis_lab,
          status: "planejado",
          created_at: previous?.created_at ?? nowIso,
        };
      });

      this.plansStore.upsertPlan(updatedPlan);
      this.plansStore.replacePlanItems(clinicId, planId, nextItems);

      if (consumedRecordIds.length > 0) {
        await this.consumePreliminaryPlanItems(actor, currentPlan.patient_id, consumedRecordIds);
      }

      return this.assembleDetails(updatedPlan);
    });
  }

  async createRevisionDraft(
    actor: TreatmentPlanActor,
    sourcePlanId: ID,
  ): Promise<TreatmentPlanWithDetails> {
    this.assertWrite(actor);
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const source = this.plansStore.findPlanById(clinicId, sourcePlanId);
      if (!source) {
        throw new NotFoundError("Plano de origem não encontrado nesta clínica.");
      }

      const sourceItems = this.plansStore
        .listItemsByPlan(clinicId, sourcePlanId)
        .filter((i) => i.status !== "cancelado");

      const totals = calculateTotals(sourceItems, source.discount_cents);
      const nowIso = this.nowProvider().toISOString();
      const revisionId = generateUuid("plan");

      const revision: TreatmentPlan = {
        id: revisionId,
        clinic_id: clinicId,
        patient_id: source.patient_id,
        dentist_id: actor.user.id,
        created_by: actor.user.id,
        title: source.title ? `${source.title} (revisão)` : undefined,
        parent_plan_id: source.id,
        status: "rascunho",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        discount_reason: source.discount_reason,
        total_cents: totals.total_cents,
        valid_until: addMonthsToLocalDate(getTodayLocalDate(this.nowProvider()), 1),
        created_at: nowIso,
        updated_at: nowIso,
      };

      const revisionItems: TreatmentItem[] = sourceItems.map((item) => {
        const snapshot = this.resolveItemCatalogSnapshot(
          clinicId,
          item.procedure_code,
          item.unit_cost_cents,
          item.triggers_prosthesis_lab,
        );
        return {
          id: generateUuid("item"),
          clinic_id: clinicId,
          treatment_plan_id: revisionId,
          odontogram_record_id: item.odontogram_record_id,
          procedure_code: item.procedure_code,
          procedure_name: item.procedure_name,
          tooth_fdi: item.tooth_fdi,
          faces: [...item.faces],
          quantity: item.quantity,
          unit_price_cents: item.unit_price_cents,
          unit_cost_cents: snapshot.unit_cost_cents,
          triggers_prosthesis_lab: snapshot.triggers_prosthesis_lab,
          status: "planejado",
          created_at: nowIso,
        };
      });

      this.plansStore.upsertPlan(revision);
      this.plansStore.replacePlanItems(clinicId, revisionId, revisionItems);

      return this.assembleDetails(revision);
    });
  }

  async createAlternativeOption(
    actor: TreatmentPlanActor,
    sourcePlanId: ID,
    title?: string,
  ): Promise<TreatmentPlanWithDetails> {
    this.assertWrite(actor);
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const source = this.plansStore.findPlanById(clinicId, sourcePlanId);
      if (!source) {
        throw new NotFoundError("Plano de origem não encontrado nesta clínica.");
      }

      const nowIso = this.nowProvider().toISOString();
      const comparisonGroupId = source.comparison_group_id ?? generateUuid("cmp");

      if (!source.comparison_group_id) {
        const taggedSource: TreatmentPlan = {
          ...source,
          comparison_group_id: comparisonGroupId,
          title: source.title ?? formatComparisonOptionTitle(0),
          updated_at: nowIso,
        };
        this.plansStore.upsertPlan(taggedSource);
      }

      const existingGroupPlans = this.plansStore
        .listPlansByPatient(clinicId, source.patient_id)
        .filter((p) => p.comparison_group_id === comparisonGroupId);

      const resolvedTitle = title?.trim() || formatComparisonOptionTitle(existingGroupPlans.length);

      const sourceItems = this.plansStore
        .listItemsByPlan(clinicId, sourcePlanId)
        .filter((i) => i.status !== "cancelado");

      const totals = calculateTotals(sourceItems, source.discount_cents);
      const alternativeId = generateUuid("plan");

      const alternative: TreatmentPlan = {
        id: alternativeId,
        clinic_id: clinicId,
        patient_id: source.patient_id,
        dentist_id: actor.user.id,
        created_by: actor.user.id,
        title: resolvedTitle,
        comparison_group_id: comparisonGroupId,
        parent_plan_id: source.id,
        status: "rascunho",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        discount_reason: source.discount_reason,
        total_cents: totals.total_cents,
        valid_until: addMonthsToLocalDate(getTodayLocalDate(this.nowProvider()), 1),
        created_at: nowIso,
        updated_at: nowIso,
      };

      const alternativeItems: TreatmentItem[] = sourceItems.map((item) => {
        const snapshot = this.resolveItemCatalogSnapshot(
          clinicId,
          item.procedure_code,
          item.unit_cost_cents,
          item.triggers_prosthesis_lab,
        );
        return {
          id: generateUuid("item"),
          clinic_id: clinicId,
          treatment_plan_id: alternativeId,
          odontogram_record_id: item.odontogram_record_id,
          procedure_code: item.procedure_code,
          procedure_name: item.procedure_name,
          tooth_fdi: item.tooth_fdi,
          faces: [...item.faces],
          quantity: item.quantity,
          unit_price_cents: item.unit_price_cents,
          unit_cost_cents: snapshot.unit_cost_cents,
          triggers_prosthesis_lab: snapshot.triggers_prosthesis_lab,
          status: "planejado",
          created_at: nowIso,
        };
      });

      this.plansStore.upsertPlan(alternative);
      this.plansStore.replacePlanItems(clinicId, alternativeId, alternativeItems);

      return this.assembleDetails(alternative);
    });
  }

  async approvePlan(
    actor: TreatmentPlanActor,
    planId: ID,
    input: ApprovePlanInput,
  ): Promise<ApprovePlanResult> {
    this.assertWrite(actor);

    const parsed = approvePlanInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados de aprovação inválidos.");
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const currentPlan = this.plansStore.findPlanById(clinicId, planId);
      if (!currentPlan) {
        throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
      }

      const idempotencyScopeKey = `${clinicId}:${planId}:${data.idempotency_key}`;
      const existingApproval = this.approvalIdempotencyKeys.get(idempotencyScopeKey);
      if (existingApproval) {
        const details = this.assembleDetails(currentPlan);
        const remainingPlan = existingApproval.remainingDraftPlanId
          ? this.plansStore.findPlanById(clinicId, existingApproval.remainingDraftPlanId)
          : undefined;
        return remainingPlan
          ? { ...details, remainingDraftPlan: this.assembleDetails(remainingPlan) }
          : details;
      }

      if (currentPlan.status !== "rascunho") {
        throw new ValidationError("Somente planos em rascunho podem ser aprovados.");
      }

      const planItems = this.plansStore.listItemsByPlan(clinicId, planId);
      const activeDraftItems = planItems.filter((item) => item.status !== "cancelado");
      if (activeDraftItems.length === 0) {
        throw new ValidationError("Adicione ao menos um procedimento ativo antes de aprovar.");
      }

      let approvedItems: TreatmentItem[];
      let unapprovedItems: TreatmentItem[];

      if (data.approved_item_ids !== undefined) {
        const uniqueSelectedIds = Array.from(new Set(data.approved_item_ids));
        const activeIdSet = new Set(activeDraftItems.map((item) => item.id));
        const unknownId = uniqueSelectedIds.find((id) => !activeIdSet.has(id));
        if (unknownId) {
          throw new ValidationError(
            "Um ou mais procedimentos selecionados não pertencem a este orçamento.",
          );
        }
        const selectedSet = new Set(uniqueSelectedIds);
        approvedItems = activeDraftItems.filter((item) => selectedSet.has(item.id));
        unapprovedItems = activeDraftItems.filter((item) => !selectedSet.has(item.id));
      } else {
        approvedItems = activeDraftItems;
        unapprovedItems = [];
      }

      const effectiveDiscountCents = data.discount_cents ?? currentPlan.discount_cents;
      const effectiveDiscountReason =
        data.discount_reason !== undefined ? data.discount_reason : currentPlan.discount_reason;

      let totals: BudgetTotals;
      try {
        totals = calculateTotals(approvedItems, effectiveDiscountCents);
      } catch (err) {
        throw new ValidationError(err instanceof Error ? err.message : "Totais inválidos.");
      }

      if (totals.activeItemCount === 0) {
        throw new ValidationError("Adicione ao menos um procedimento ativo antes de aprovar.");
      }
      if (totals.total_cents <= 0) {
        throw new ValidationError(
          "O valor total líquido do orçamento deve ser maior que zero para gerar parcelas.",
        );
      }

      const validatedDiscountReason = this.assertDiscountAuditPolicy(
        clinicId,
        totals.subtotal_cents,
        totals.discount_cents,
        effectiveDiscountReason,
      );

      let installments: PlannedInstallment[];
      try {
        installments = buildInstallments({
          total_cents: totals.total_cents,
          installment_count: data.installment_count,
          first_due_date: data.first_due_date,
          due_dates: data.due_dates,
          down_payment_cents: data.down_payment_cents,
        });
      } catch (err) {
        throw new ValidationError(err instanceof Error ? err.message : "Parcelamento inválido.");
      }

      // Enforce UNIQUE(treatment_plan_id, installment_no) constraint
      const existingInstallments = new Set(
        this.transactionsStore
          .listByPlan(clinicId, planId)
          .filter((tx) => tx.installment_no !== undefined)
          .map((tx) => tx.installment_no),
      );
      for (const inst of installments) {
        if (existingInstallments.has(inst.installment_no)) {
          throw new ConflictError(
            `Parcela ${inst.installment_no} já registrada para este plano de tratamento.`,
          );
        }
      }

      const nowIso = this.nowProvider().toISOString();
      const unapprovedSet = new Set(unapprovedItems.map((item) => item.id));
      const updatedPlanItems: TreatmentItem[] = planItems.map((item) =>
        unapprovedSet.has(item.id) ? { ...item, status: "cancelado" } : item,
      );

      const approvedPlan: TreatmentPlan = {
        ...currentPlan,
        status: "aprovado",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        discount_reason: validatedDiscountReason,
        total_cents: totals.total_cents,
        approved_by: actor.user.id,
        approved_at: nowIso,
        updated_at: nowIso,
      };

      const generatedTransactions: Transaction[] = installments.map((inst) => ({
        id: generateUuid("tx"),
        clinic_id: clinicId,
        patient_id: currentPlan.patient_id,
        treatment_plan_id: planId,
        created_by: actor.user.id,
        kind: "receita",
        status: "pendente",
        description: inst.is_down_payment
          ? `Entrada (Parcela ${inst.installment_no}/${inst.installment_count}) — Plano de tratamento`
          : `Parcela ${inst.installment_no}/${inst.installment_count} — Plano de tratamento`,
        category: "Tratamento odontológico",
        amount_cents: inst.amount_cents,
        due_date: inst.due_date,
        installment_no: inst.installment_no,
        installment_count: inst.installment_count,
        created_at: nowIso,
        updated_at: nowIso,
      }));

      // Atomic commit of pending receivable installments + frozen plan + cancelled unapproved items
      this.transactionsStore.appendAtomic(clinicId, generatedTransactions);
      this.plansStore.replacePlanItems(clinicId, planId, updatedPlanItems);
      this.plansStore.upsertPlan(approvedPlan);

      let remainingDraftPlan: TreatmentPlanWithDetails | undefined;
      if (unapprovedItems.length > 0 && data.create_remaining_draft === true) {
        const remainingTotals = calculateTotals(unapprovedItems, toCents(0));
        const remainingPlanId = generateUuid("plan");
        const remainingPlan: TreatmentPlan = {
          id: remainingPlanId,
          clinic_id: clinicId,
          patient_id: currentPlan.patient_id,
          dentist_id: currentPlan.dentist_id,
          created_by: actor.user.id,
          title: "Itens pendentes de aprovação",
          parent_plan_id: currentPlan.id,
          status: "rascunho",
          subtotal_cents: remainingTotals.subtotal_cents,
          discount_cents: toCents(0),
          total_cents: remainingTotals.total_cents,
          valid_until:
            currentPlan.valid_until ??
            addMonthsToLocalDate(getTodayLocalDate(this.nowProvider()), 1),
          created_at: nowIso,
          updated_at: nowIso,
        };

        const remainingItems: TreatmentItem[] = unapprovedItems.map((item) => ({
          id: generateUuid("item"),
          clinic_id: clinicId,
          treatment_plan_id: remainingPlanId,
          odontogram_record_id: item.odontogram_record_id,
          procedure_code: item.procedure_code,
          procedure_name: item.procedure_name,
          tooth_fdi: item.tooth_fdi,
          faces: [...item.faces],
          quantity: item.quantity,
          unit_price_cents: item.unit_price_cents,
          unit_cost_cents: item.unit_cost_cents,
          triggers_prosthesis_lab: item.triggers_prosthesis_lab,
          status: "planejado",
          created_at: nowIso,
        }));

        this.plansStore.upsertPlan(remainingPlan);
        this.plansStore.replacePlanItems(clinicId, remainingPlanId, remainingItems);
        remainingDraftPlan = this.assembleDetails(remainingPlan);
      }

      this.approvalIdempotencyKeys.set(idempotencyScopeKey, {
        planId,
        remainingDraftPlanId: remainingDraftPlan?.plan.id,
      });

      const approvedDetails = this.assembleDetails(approvedPlan);
      return remainingDraftPlan ? { ...approvedDetails, remainingDraftPlan } : approvedDetails;
    });
  }

  async updateItemStatus(
    actor: TreatmentPlanActor,
    planId: ID,
    itemId: ID,
    input: UpdateItemStatusInput,
  ): Promise<TreatmentPlanWithDetails> {
    this.assertWrite(actor);

    const parsed = updateItemStatusInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Dados de atualização inválidos.",
      );
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const currentPlan = this.plansStore.findPlanById(clinicId, planId);
      if (!currentPlan) {
        throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
      }

      if (currentPlan.status === "rascunho") {
        throw new ValidationError("Aprove o plano antes de atualizar a execução dos itens.");
      }

      const planItems = this.plansStore.listItemsByPlan(clinicId, planId);
      const currentItem = planItems.find((i) => i.id === itemId);
      if (!currentItem) {
        throw new NotFoundError("Item do plano não encontrado.");
      }

      if (!canTransitionItemStatus(currentItem.status, data.status)) {
        throw new ValidationError(
          `Transição inválida para o item: "${currentItem.status}" → "${data.status}".`,
        );
      }

      if (data.status === "concluido") {
        if (!data.clinical_evolution_id) {
          throw new ValidationError(
            "Concluir procedimento exige vincular uma evolução clínica SOAP do paciente.",
          );
        }
        const evolutions = await this.listEvolutionsByPatient(actor, currentPlan.patient_id);
        const evolution = evolutions.find(
          (e) =>
            e.id === data.clinical_evolution_id &&
            e.clinic_id === clinicId &&
            e.patient_id === currentPlan.patient_id,
        );
        if (!evolution) {
          throw new ValidationError(
            "Evolução clínica informada não pertence a este paciente ou clínica.",
          );
        }

        if (data.odontogram_update_state) {
          if (!currentItem.tooth_fdi) {
            throw new ValidationError(
              "Apenas procedimentos vinculados a um dente FDI podem atualizar o odontograma.",
            );
          }
          const req = getConditionScopeRequirement(data.odontogram_update_state);
          if (req === "faces" && currentItem.faces.length === 0) {
            throw new ValidationError(
              "A condição selecionada no odontograma exige faces informadas no procedimento.",
            );
          }
          const wholeTooth =
            req === "whole_tooth" ? true : req === "faces" ? false : currentItem.faces.length === 0;
          await this.applyOdontogramCompletion(actor, currentPlan.patient_id, {
            tooth_fdi: currentItem.tooth_fdi,
            whole_tooth: wholeTooth,
            faces: wholeTooth ? [] : [...currentItem.faces],
            state: data.odontogram_update_state,
            notes: `Atualizado após conclusão do item "${currentItem.procedure_name}"`,
          });
        }
      }

      const nowIso = this.nowProvider().toISOString();
      const updatedItem: TreatmentItem = {
        ...currentItem,
        status: data.status,
        clinical_evolution_id:
          data.status === "concluido"
            ? data.clinical_evolution_id
            : currentItem.clinical_evolution_id,
        completed_at: data.status === "concluido" ? nowIso : currentItem.completed_at,
      };
      this.plansStore.upsertItem(updatedItem);

      const refreshedItems = this.plansStore.listItemsByPlan(clinicId, planId);
      const nextPlanStatus = derivePlanStatusAfterItemChange(currentPlan.status, refreshedItems);
      const updatedPlan: TreatmentPlan = {
        ...currentPlan,
        status: nextPlanStatus,
        updated_at: nowIso,
      };
      this.plansStore.upsertPlan(updatedPlan);

      return this.assembleDetails(updatedPlan);
    });
  }
}

export function createInMemoryTreatmentPlansRepository(
  options?: InMemoryTreatmentPlansRepositoryOptions,
): TreatmentPlansRepository {
  return new InMemoryTreatmentPlansRepository(options);
}

export const treatmentPlansRepository: TreatmentPlansRepository =
  new InMemoryTreatmentPlansRepository();
