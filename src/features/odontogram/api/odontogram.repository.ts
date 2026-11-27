import type {
  ID,
  OdontogramRecord,
  Patient,
  ToothCondition,
  ToothFDI,
  ToothFace,
  User,
} from "@/shared/types/domain";
import { isToothFDI } from "@/shared/types/domain";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { DEMO_CLINIC, DEMO_USERS, hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  defaultProcedureLabelForRecord,
  planRecordTransitionsOnAdd,
  validateOdontogramScope,
  type PreliminaryPlanItem,
} from "@/features/odontogram/lib/odontogram-rules";

export interface OdontogramActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface AddOdontogramRecordInput {
  tooth_fdi: string;
  whole_tooth: boolean;
  faces: ToothFace[];
  state: ToothCondition;
  notes?: string;
}

export interface AddPreliminaryPlanItemInput {
  odontogram_record_id?: ID;
  tooth_fdi: string;
  faces: ToothFace[];
  source_state: ToothCondition;
  procedure_label?: string;
  notes?: string;
}

export interface ConsumePreliminaryPlanItemsInput {
  itemIds?: readonly ID[];
  recordIds?: readonly ID[];
}

export interface OdontogramRepository {
  listRecords(actor: OdontogramActor, patientId: ID): Promise<OdontogramRecord[]>;
  getRecordById(
    actor: OdontogramActor,
    patientId: ID,
    recordId: ID,
  ): Promise<OdontogramRecord | null>;
  addRecord(
    actor: OdontogramActor,
    patientId: ID,
    input: AddOdontogramRecordInput,
  ): Promise<{ created: OdontogramRecord; closedIds: ID[] }>;
  closeRecord(actor: OdontogramActor, patientId: ID, recordId: ID): Promise<OdontogramRecord>;
  listPreliminaryPlanItems(actor: OdontogramActor, patientId: ID): Promise<PreliminaryPlanItem[]>;
  addPreliminaryPlanItem(
    actor: OdontogramActor,
    patientId: ID,
    input: AddPreliminaryPlanItemInput,
  ): Promise<PreliminaryPlanItem>;
  consumePreliminaryPlanItems(
    actor: OdontogramActor,
    patientId: ID,
    input: ConsumePreliminaryPlanItemsInput,
  ): Promise<number>;
}

const FICTITIOUS_DEMO_RECORDS: OdontogramRecord[] = [
  {
    id: "88888888-8888-4888-8888-888888888801",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    created_by: DEMO_USERS[0].id,
    tooth_fdi: "16" as ToothFDI,
    faces: [],
    whole_tooth: true,
    state: "canal_endodontia",
    active: true,
    notes: "Endodontia prévia documentada.",
    created_at: "2026-02-01T14:20:00.000Z",
  },
  {
    id: "88888888-8888-4888-8888-888888888802",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    created_by: DEMO_USERS[0].id,
    tooth_fdi: "16" as ToothFDI,
    faces: ["O/I"],
    whole_tooth: false,
    state: "restaurado",
    active: true,
    notes: "Restauração oclusal em resina.",
    created_at: "2026-02-01T14:25:00.000Z",
  },
  {
    id: "88888888-8888-4888-8888-888888888803",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    created_by: DEMO_USERS[0].id,
    tooth_fdi: "26" as ToothFDI,
    faces: ["M", "O/I"],
    whole_tooth: false,
    state: "cariado",
    active: true,
    notes: "Lesão cariosa mesio-oclusal.",
    created_at: "2026-02-15T10:40:00.000Z",
  },
  {
    id: "88888888-8888-4888-8888-888888888804",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333301",
    created_by: DEMO_USERS[0].id,
    tooth_fdi: "36" as ToothFDI,
    faces: [],
    whole_tooth: true,
    state: "ausente",
    active: true,
    created_at: "2026-02-15T10:45:00.000Z",
  },
  {
    id: "88888888-8888-4888-8888-888888888805",
    clinic_id: DEMO_CLINIC.id,
    patient_id: "33333333-3333-4333-8333-333333333302",
    created_by: DEMO_USERS[1].id,
    tooth_fdi: "55" as ToothFDI,
    faces: ["O/I"],
    whole_tooth: false,
    state: "restaurado",
    active: true,
    notes: "Selante / restauração preventiva em molar decíduo.",
    created_at: "2026-02-10T16:15:00.000Z",
  },
];

function cloneRecord(item: OdontogramRecord): OdontogramRecord {
  return { ...item, faces: [...item.faces] };
}

function clonePreliminaryItem(item: PreliminaryPlanItem): PreliminaryPlanItem {
  return { ...item, faces: [...item.faces] };
}

function generateUuid(prefix: string): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryOdontogramRepositoryOptions {
  initialRecords?: OdontogramRecord[];
  initialPreliminaryItems?: PreliminaryPlanItem[];
  getPatientById?: (actor: OdontogramActor, patientId: ID) => Promise<Patient | null>;
  nowProvider?: () => Date;
}

export class InMemoryOdontogramRepository implements OdontogramRepository {
  private records: OdontogramRecord[];
  private preliminaryItems: PreliminaryPlanItem[];
  private readonly getPatientById: (
    actor: OdontogramActor,
    patientId: ID,
  ) => Promise<Patient | null>;
  private readonly nowProvider: () => Date;

  constructor(options: InMemoryOdontogramRepositoryOptions = {}) {
    this.records = (options.initialRecords ?? FICTITIOUS_DEMO_RECORDS).map(cloneRecord);
    this.preliminaryItems = (options.initialPreliminaryItems ?? []).map(clonePreliminaryItem);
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
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  private assertClinicalAccess(actor: OdontogramActor): void {
    if (!hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError(
        "Apenas dentistas ativos com CRO podem acessar ou editar o odontograma.",
      );
    }
  }

  async listRecords(actor: OdontogramActor, patientId: ID): Promise<OdontogramRecord[]> {
    this.assertClinicalAccess(actor);
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    return this.records
      .filter((r) => r.clinic_id === actor.user.clinic_id && r.patient_id === patientId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map(cloneRecord);
  }

  async getRecordById(
    actor: OdontogramActor,
    patientId: ID,
    recordId: ID,
  ): Promise<OdontogramRecord | null> {
    if (
      !hasPermission(actor.user, "clinical:access") &&
      !hasPermission(actor.user, "plans:write")
    ) {
      throw new ForbiddenError("Usuário sem permissão para consultar achado do odontograma.");
    }
    const found = this.records.find(
      (r) =>
        r.id === recordId && r.clinic_id === actor.user.clinic_id && r.patient_id === patientId,
    );
    return found ? cloneRecord(found) : null;
  }

  async addRecord(
    actor: OdontogramActor,
    patientId: ID,
    input: AddOdontogramRecordInput,
  ): Promise<{ created: OdontogramRecord; closedIds: ID[] }> {
    this.assertClinicalAccess(actor);
    if (!isToothFDI(input.tooth_fdi)) {
      throw new ValidationError(`Código FDI inválido: "${input.tooth_fdi}".`);
    }

    const uniqueFaces = Array.from(new Set(input.faces));
    const scopeCheck = validateOdontogramScope(input.state, input.whole_tooth, uniqueFaces);
    if (!scopeCheck.valid) {
      throw new ValidationError(scopeCheck.error);
    }

    const clinicId = actor.user.clinic_id;
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== clinicId) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    const activeForTooth = this.records.filter(
      (r) =>
        r.clinic_id === clinicId &&
        r.patient_id === patientId &&
        r.tooth_fdi === input.tooth_fdi &&
        r.active,
    );

    const { recordsToClose, replacementRecords } = planRecordTransitionsOnAdd(
      {
        state: input.state,
        whole_tooth: input.whole_tooth,
        faces: input.whole_tooth ? [] : uniqueFaces,
      },
      activeForTooth,
    );

    const nowIso = this.nowProvider().toISOString();
    const closedIds: ID[] = [];

    for (const target of recordsToClose) {
      const stored = this.records.find((r) => r.id === target.id);
      if (stored && stored.active) {
        stored.active = false;
        stored.ended_at = nowIso;
        closedIds.push(stored.id);
      }
    }

    for (const draft of replacementRecords) {
      this.records.push({
        id: generateUuid("odo"),
        clinic_id: clinicId,
        patient_id: patientId,
        created_by: actor.user.id,
        tooth_fdi: input.tooth_fdi,
        faces: [...draft.faces],
        whole_tooth: false,
        state: draft.state,
        active: true,
        notes: draft.notes,
        supersedes_id: draft.supersedes_id,
        created_at: nowIso,
      });
    }

    const trimmedNotes = input.notes?.trim();
    const created: OdontogramRecord = {
      id: generateUuid("odo"),
      clinic_id: clinicId,
      patient_id: patientId,
      created_by: actor.user.id,
      tooth_fdi: input.tooth_fdi,
      faces: input.whole_tooth ? [] : uniqueFaces,
      whole_tooth: input.whole_tooth,
      state: input.state,
      active: true,
      notes: trimmedNotes ? trimmedNotes : undefined,
      created_at: nowIso,
    };

    this.records.push(cloneRecord(created));
    return { created: cloneRecord(created), closedIds };
  }

  async closeRecord(
    actor: OdontogramActor,
    patientId: ID,
    recordId: ID,
  ): Promise<OdontogramRecord> {
    this.assertClinicalAccess(actor);
    const found = this.records.find(
      (r) =>
        r.id === recordId && r.clinic_id === actor.user.clinic_id && r.patient_id === patientId,
    );
    if (!found) {
      throw new NotFoundError("Registro do odontograma não encontrado nesta clínica.");
    }
    if (!found.active) {
      return cloneRecord(found);
    }

    found.active = false;
    found.ended_at = this.nowProvider().toISOString();
    return cloneRecord(found);
  }

  async listPreliminaryPlanItems(
    actor: OdontogramActor,
    patientId: ID,
  ): Promise<PreliminaryPlanItem[]> {
    if (!hasPermission(actor.user, "clinical:access") && !hasPermission(actor.user, "plans:read")) {
      throw new ForbiddenError("Usuário sem permissão para consultar itens planejados.");
    }
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    return this.preliminaryItems
      .filter((item) => item.clinic_id === actor.user.clinic_id && item.patient_id === patientId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map(clonePreliminaryItem);
  }

  async addPreliminaryPlanItem(
    actor: OdontogramActor,
    patientId: ID,
    input: AddPreliminaryPlanItemInput,
  ): Promise<PreliminaryPlanItem> {
    this.assertClinicalAccess(actor);
    if (!isToothFDI(input.tooth_fdi)) {
      throw new ValidationError(`Código FDI inválido: "${input.tooth_fdi}".`);
    }

    const clinicId = actor.user.clinic_id;
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== clinicId) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    let resolvedFaces = Array.from(new Set(input.faces));
    let resolvedState = input.source_state;

    if (input.odontogram_record_id) {
      const sourceRecord = this.records.find(
        (r) =>
          r.id === input.odontogram_record_id &&
          r.clinic_id === clinicId &&
          r.patient_id === patientId,
      );
      if (!sourceRecord) {
        throw new NotFoundError("Achado de origem no odontograma não encontrado.");
      }
      if (sourceRecord.tooth_fdi !== input.tooth_fdi) {
        throw new ValidationError("O dente do item planejado deve corresponder ao achado.");
      }
      resolvedFaces = [...sourceRecord.faces];
      resolvedState = sourceRecord.state;
    }

    const procedureLabel =
      input.procedure_label?.trim() ||
      defaultProcedureLabelForRecord(resolvedState, input.tooth_fdi, resolvedFaces);

    const item: PreliminaryPlanItem = {
      id: generateUuid("plan-item"),
      clinic_id: clinicId,
      patient_id: patientId,
      odontogram_record_id: input.odontogram_record_id,
      tooth_fdi: input.tooth_fdi,
      faces: resolvedFaces,
      source_state: resolvedState,
      procedure_label: procedureLabel,
      notes: input.notes?.trim() || undefined,
      created_by: actor.user.id,
      created_at: this.nowProvider().toISOString(),
    };

    // Planejamento é apenas overlay e nunca altera nem encerra registros diagnósticos (OD-05)
    this.preliminaryItems.push(clonePreliminaryItem(item));
    return clonePreliminaryItem(item);
  }

  async consumePreliminaryPlanItems(
    actor: OdontogramActor,
    patientId: ID,
    input: ConsumePreliminaryPlanItemsInput,
  ): Promise<number> {
    if (
      !hasPermission(actor.user, "clinical:access") &&
      !hasPermission(actor.user, "plans:write")
    ) {
      throw new ForbiddenError("Usuário sem permissão para consumir itens preliminares.");
    }
    const itemIdSet = new Set(input.itemIds ?? []);
    const recordIdSet = new Set(input.recordIds ?? []);
    if (itemIdSet.size === 0 && recordIdSet.size === 0) {
      return 0;
    }

    const before = this.preliminaryItems.length;
    this.preliminaryItems = this.preliminaryItems.filter((item) => {
      if (item.clinic_id !== actor.user.clinic_id || item.patient_id !== patientId) {
        return true;
      }
      if (itemIdSet.has(item.id)) {
        return false;
      }
      if (item.odontogram_record_id && recordIdSet.has(item.odontogram_record_id)) {
        return false;
      }
      return true;
    });
    return before - this.preliminaryItems.length;
  }
}

export function createInMemoryOdontogramRepository(
  options?: InMemoryOdontogramRepositoryOptions,
): OdontogramRepository {
  return new InMemoryOdontogramRepository(options);
}

export const odontogramRepository: OdontogramRepository = new InMemoryOdontogramRepository();
