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
  createDemoTransactionsStore,
  sharedDemoTransactionsStore,
  type InMemoryDemoTransactionsStore,
} from "@/shared/api/demo-transactions-store";
import { toCents } from "@/shared/lib/money";
import { getTodayLocalDate } from "@/shared/lib/date";
import { DEMO_CLINIC, DEMO_USERS, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import { evolutionsRepository } from "@/features/clinical";
import { getConditionScopeRequirement, odontogramRepository } from "@/features/odontogram";
import {
  addMonthsToLocalDate,
  buildInstallments,
  calculateTotals,
  canEditPlan,
  canTransitionItemStatus,
  derivePlanStatusAfterItemChange,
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

export interface CreateDraftPlanInput {
  items?: DraftItemInput[];
  discount_cents?: Cents;
  valid_until?: string;
}

export interface TreatmentPlansRepository {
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
  approvePlan(
    actor: TreatmentPlanActor,
    planId: ID,
    input: ApprovePlanInput,
  ): Promise<TreatmentPlanWithDetails>;
  updateItemStatus(
    actor: TreatmentPlanActor,
    planId: ID,
    itemId: ID,
    input: UpdateItemStatusInput,
  ): Promise<TreatmentPlanWithDetails>;
}

const DEMO_PLAN_MARIANA_ID = "99999999-9999-4999-8999-999999999901";
const DEMO_PLAN_PEDRO_ID = "99999999-9999-4999-8999-999999999902";

function createDemoPlansSeed(): {
  plans: TreatmentPlan[];
  items: TreatmentItem[];
} {
  const validUntil = addMonthsToLocalDate(getTodayLocalDate(), 1);
  return {
    plans: [
      {
        id: DEMO_PLAN_MARIANA_ID,
        clinic_id: DEMO_CLINIC.id,
        patient_id: "33333333-3333-4333-8333-333333333301",
        dentist_id: DEMO_USERS[0].id,
        created_by: DEMO_USERS[0].id,
        status: "rascunho",
        subtotal_cents: toCents(40000),
        discount_cents: toCents(0),
        total_cents: toCents(40000),
        valid_until: validUntil,
        created_at: "2026-02-15T11:15:00.000Z",
        updated_at: "2026-02-15T11:15:00.000Z",
      },
      {
        id: DEMO_PLAN_PEDRO_ID,
        clinic_id: DEMO_CLINIC.id,
        patient_id: "33333333-3333-4333-8333-333333333302",
        dentist_id: DEMO_USERS[1].id,
        created_by: DEMO_USERS[1].id,
        status: "aprovado",
        subtotal_cents: toCents(12000),
        discount_cents: toCents(0),
        total_cents: toCents(12000),
        valid_until: validUntil,
        approved_by: DEMO_USERS[1].id,
        approved_at: "2026-02-10T16:30:00.000Z",
        created_at: "2026-02-10T16:20:00.000Z",
        updated_at: "2026-02-10T16:30:00.000Z",
      },
    ],
    items: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
        clinic_id: DEMO_CLINIC.id,
        treatment_plan_id: DEMO_PLAN_MARIANA_ID,
        odontogram_record_id: "88888888-8888-4888-8888-888888888803",
        procedure_code: "REST-RES",
        procedure_name: "Restauração em resina composta",
        tooth_fdi: "26" as ToothFDI,
        faces: ["M", "O/I"],
        quantity: 1,
        unit_price_cents: toCents(22000),
        status: "planejado",
        created_at: "2026-02-15T11:15:00.000Z",
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02",
        clinic_id: DEMO_CLINIC.id,
        treatment_plan_id: DEMO_PLAN_MARIANA_ID,
        procedure_code: "PROF-LIMP",
        procedure_name: "Profilaxia e raspagem supragengival",
        faces: [],
        quantity: 1,
        unit_price_cents: toCents(18000),
        status: "planejado",
        created_at: "2026-02-15T11:15:00.000Z",
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03",
        clinic_id: DEMO_CLINIC.id,
        treatment_plan_id: DEMO_PLAN_PEDRO_ID,
        procedure_code: "PREV-SEL",
        procedure_name: "Aplicação de selante oclusal",
        tooth_fdi: "55" as ToothFDI,
        faces: ["O/I"],
        quantity: 1,
        unit_price_cents: toCents(12000),
        status: "planejado",
        created_at: "2026-02-10T16:20:00.000Z",
      },
    ],
  };
}

function clonePlan(plan: TreatmentPlan): TreatmentPlan {
  return { ...plan };
}

function cloneItem(item: TreatmentItem): TreatmentItem {
  return { ...item, faces: [...item.faces] };
}

function generateUuid(prefix: string): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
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
  transactionsStore?: InMemoryDemoTransactionsStore;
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

export class InMemoryTreatmentPlansRepository implements TreatmentPlansRepository {
  private plans: TreatmentPlan[];
  private items: TreatmentItem[];
  private readonly transactionsStore: InMemoryDemoTransactionsStore;
  private readonly approvalIdempotencyKeys = new Map<string, ID>();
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
    const seed = createDemoPlansSeed();
    this.plans = (options.initialPlans ?? seed.plans).map(clonePlan);
    this.items = (options.initialItems ?? seed.items).map(cloneItem);
    this.transactionsStore =
      options.transactionsStore ??
      (options.initialTransactions !== undefined
        ? createDemoTransactionsStore(options.initialTransactions)
        : sharedDemoTransactionsStore);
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
    const planItems = this.items
      .filter((i) => i.clinic_id === plan.clinic_id && i.treatment_plan_id === plan.id)
      .map(cloneItem);
    const planTransactions = this.transactionsStore.listByPlan(plan.clinic_id, plan.id);

    return {
      plan: clonePlan(plan),
      items: planItems,
      transactions: planTransactions,
    };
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

    return this.plans
      .filter((p) => p.clinic_id === actor.user.clinic_id && p.patient_id === patientId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((p) => this.assembleDetails(p));
  }

  async getPlanById(
    actor: TreatmentPlanActor,
    planId: ID,
  ): Promise<TreatmentPlanWithDetails | null> {
    this.assertRead(actor);
    const plan = this.plans.find((p) => p.id === planId && p.clinic_id === actor.user.clinic_id);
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
      items: input.items ?? [],
      discount_cents: input.discount_cents ?? toCents(0),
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
        status: "rascunho",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        total_cents: totals.total_cents,
        valid_until:
          parsed.data.valid_until ?? addMonthsToLocalDate(getTodayLocalDate(this.nowProvider()), 1),
        created_at: nowIso,
        updated_at: nowIso,
      };

      this.plans.push(clonePlan(createdPlan));

      for (const itemInput of parsed.data.items) {
        const createdItem: TreatmentItem = {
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
          status: "planejado",
          created_at: nowIso,
        };
        this.items.push(cloneItem(createdItem));
      }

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
      const planIndex = this.plans.findIndex((p) => p.id === planId && p.clinic_id === clinicId);
      if (planIndex === -1) {
        throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
      }

      const currentPlan = this.plans[planIndex];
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

      const consumedRecordIds = await this.validateDraftItemsOrigin(
        actor,
        currentPlan.patient_id,
        parsed.data.items,
      );

      const nowIso = this.nowProvider().toISOString();
      const updatedPlan: TreatmentPlan = {
        ...currentPlan,
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        total_cents: totals.total_cents,
        valid_until: parsed.data.valid_until,
        updated_at: nowIso,
      };
      this.plans[planIndex] = clonePlan(updatedPlan);

      // Replace draft items atomically
      const existingById = new Map(
        this.items
          .filter((i) => i.clinic_id === clinicId && i.treatment_plan_id === planId)
          .map((i) => [i.id, i]),
      );
      this.items = this.items.filter(
        (i) => !(i.clinic_id === clinicId && i.treatment_plan_id === planId),
      );

      for (const itemInput of parsed.data.items) {
        const previous = itemInput.id ? existingById.get(itemInput.id) : undefined;
        this.items.push({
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
          status: "planejado",
          created_at: previous?.created_at ?? nowIso,
        });
      }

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
      const source = this.plans.find((p) => p.id === sourcePlanId && p.clinic_id === clinicId);
      if (!source) {
        throw new NotFoundError("Plano de origem não encontrado nesta clínica.");
      }

      const sourceItems = this.items.filter(
        (i) =>
          i.clinic_id === clinicId &&
          i.treatment_plan_id === sourcePlanId &&
          i.status !== "cancelado",
      );

      const totals = calculateTotals(sourceItems, source.discount_cents);
      const nowIso = this.nowProvider().toISOString();
      const revisionId = generateUuid("plan");

      const revision: TreatmentPlan = {
        id: revisionId,
        clinic_id: clinicId,
        patient_id: source.patient_id,
        dentist_id: actor.user.id,
        created_by: actor.user.id,
        status: "rascunho",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
        total_cents: totals.total_cents,
        valid_until: addMonthsToLocalDate(getTodayLocalDate(this.nowProvider()), 1),
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.plans.push(clonePlan(revision));

      for (const item of sourceItems) {
        this.items.push({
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
          status: "planejado",
          created_at: nowIso,
        });
      }

      return this.assembleDetails(revision);
    });
  }

  async approvePlan(
    actor: TreatmentPlanActor,
    planId: ID,
    input: ApprovePlanInput,
  ): Promise<TreatmentPlanWithDetails> {
    this.assertWrite(actor);

    const parsed = approvePlanInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados de aprovação inválidos.");
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    return this.withClinicTransaction(clinicId, async () => {
      const planIndex = this.plans.findIndex((p) => p.id === planId && p.clinic_id === clinicId);
      if (planIndex === -1) {
        throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
      }

      const idempotencyScopeKey = `${clinicId}:${planId}:${data.idempotency_key}`;
      const existingApprovedId = this.approvalIdempotencyKeys.get(idempotencyScopeKey);
      if (existingApprovedId) {
        return this.assembleDetails(this.plans[planIndex]);
      }

      const currentPlan = this.plans[planIndex];
      if (currentPlan.status !== "rascunho") {
        throw new ValidationError("Somente planos em rascunho podem ser aprovados.");
      }

      const planItems = this.items.filter(
        (i) => i.clinic_id === clinicId && i.treatment_plan_id === planId,
      );
      const totals = calculateTotals(planItems, currentPlan.discount_cents);
      if (totals.activeItemCount === 0) {
        throw new ValidationError("Adicione ao menos um procedimento ativo antes de aprovar.");
      }
      if (totals.total_cents <= 0) {
        throw new ValidationError(
          "O valor total líquido do orçamento deve ser maior que zero para gerar parcelas.",
        );
      }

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
      const approvedPlan: TreatmentPlan = {
        ...currentPlan,
        status: "aprovado",
        subtotal_cents: totals.subtotal_cents,
        discount_cents: totals.discount_cents,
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

      // Atomic commit of pending receivable installments + frozen plan
      this.transactionsStore.appendAtomic(clinicId, generatedTransactions);
      this.plans[planIndex] = clonePlan(approvedPlan);
      this.approvalIdempotencyKeys.set(idempotencyScopeKey, planId);

      return this.assembleDetails(approvedPlan);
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
      const planIndex = this.plans.findIndex((p) => p.id === planId && p.clinic_id === clinicId);
      if (planIndex === -1) {
        throw new NotFoundError("Plano de tratamento não encontrado nesta clínica.");
      }

      const currentPlan = this.plans[planIndex];
      if (currentPlan.status === "rascunho") {
        throw new ValidationError("Aprove o plano antes de atualizar a execução dos itens.");
      }

      const itemIndex = this.items.findIndex(
        (i) => i.id === itemId && i.treatment_plan_id === planId && i.clinic_id === clinicId,
      );
      if (itemIndex === -1) {
        throw new NotFoundError("Item do plano não encontrado.");
      }

      const currentItem = this.items[itemIndex];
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
      this.items[itemIndex] = {
        ...currentItem,
        status: data.status,
        clinical_evolution_id:
          data.status === "concluido"
            ? data.clinical_evolution_id
            : currentItem.clinical_evolution_id,
        completed_at: data.status === "concluido" ? nowIso : currentItem.completed_at,
      };

      const planItems = this.items.filter(
        (i) => i.clinic_id === clinicId && i.treatment_plan_id === planId,
      );
      const nextPlanStatus = derivePlanStatusAfterItemChange(currentPlan.status, planItems);
      this.plans[planIndex] = {
        ...currentPlan,
        status: nextPlanStatus,
        updated_at: nowIso,
      };

      return this.assembleDetails(this.plans[planIndex]);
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
