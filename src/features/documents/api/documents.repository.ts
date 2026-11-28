import type { ID, Patient, PatientDocument, User } from "@/shared/types/domain";
import {
  ForbiddenError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";
import { hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  treatmentPlansRepository,
  type TreatmentPlanWithDetails,
} from "@/features/treatment-plans";
import {
  createPatientDocumentSchema,
  isClinicalDocumentType,
  type CreatePatientDocumentInput,
} from "@/features/documents/schemas/document.schema";

export const DOCUMENTS_REPOSITORY_MODE = REPOSITORY_MODE;

export interface DocumentActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

/**
 * Immutable repository contract for clinical documents and service contracts.
 * No destructive edits and no hard deletes are allowed.
 */
export interface DocumentsRepository {
  listByPatient(actor: DocumentActor, patientId: ID): Promise<PatientDocument[]>;
  getById(actor: DocumentActor, documentId: ID): Promise<PatientDocument | null>;
  createDocument(
    actor: DocumentActor,
    patientId: ID,
    input: CreatePatientDocumentInput,
  ): Promise<PatientDocument>;
}

function cloneDocument(doc: PatientDocument): PatientDocument {
  return {
    ...doc,
    metadata: doc.metadata
      ? {
          ...doc.metadata,
          prescription_items: doc.metadata.prescription_items
            ? doc.metadata.prescription_items.map((item) => ({ ...item }))
            : undefined,
        }
      : undefined,
  };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `doc-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryDocumentsRepositoryOptions {
  initialDocuments?: readonly PatientDocument[];
  getPatientById?: (actor: DocumentActor, patientId: ID) => Promise<Patient | null>;
  getPlanById?: (actor: DocumentActor, planId: ID) => Promise<TreatmentPlanWithDetails | null>;
  nowProvider?: () => Date;
}

export class InMemoryDocumentsRepository implements DocumentsRepository {
  private readonly documents: PatientDocument[];
  private readonly getPatientById: (actor: DocumentActor, patientId: ID) => Promise<Patient | null>;
  private readonly getPlanById: (
    actor: DocumentActor,
    planId: ID,
  ) => Promise<TreatmentPlanWithDetails | null>;
  private readonly nowProvider: () => Date;

  constructor(options: InMemoryDocumentsRepositoryOptions = {}) {
    this.documents = (options.initialDocuments ?? []).map(cloneDocument);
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
    this.getPlanById =
      options.getPlanById ??
      ((actor, planId) => treatmentPlansRepository.getPlanById({ user: actor.user }, planId));
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  private assertCanReadDocuments(actor: DocumentActor): void {
    if (!hasPermission(actor.user, "documents:read")) {
      throw new ForbiddenError("Usuário sem permissão para acessar documentos.");
    }
  }

  async listByPatient(actor: DocumentActor, patientId: ID): Promise<PatientDocument[]> {
    this.assertCanReadDocuments(actor);
    const clinicId = actor.user.clinic_id;

    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== clinicId) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    const canReadClinical = hasPermission(actor.user, "clinical:access");

    return this.documents
      .filter((doc) => {
        if (doc.clinic_id !== clinicId || doc.patient_id !== patientId) {
          return false;
        }
        if (isClinicalDocumentType(doc.type) && !canReadClinical) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map(cloneDocument);
  }

  async getById(actor: DocumentActor, documentId: ID): Promise<PatientDocument | null> {
    this.assertCanReadDocuments(actor);
    const clinicId = actor.user.clinic_id;

    const found = this.documents.find((doc) => doc.clinic_id === clinicId && doc.id === documentId);
    if (!found) {
      return null;
    }

    if (isClinicalDocumentType(found.type) && !hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError(
        "Acesso negado: receituários, atestados e termos clínicos (TCLE) são restritos a dentistas.",
      );
    }

    return cloneDocument(found);
  }

  async createDocument(
    actor: DocumentActor,
    patientId: ID,
    input: CreatePatientDocumentInput,
  ): Promise<PatientDocument> {
    const parsed = createPatientDocumentSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados do documento inválidos.");
    }
    const data = parsed.data;
    const clinicId = actor.user.clinic_id;

    if (isClinicalDocumentType(data.type)) {
      if (!hasPermission(actor.user, "clinical:access")) {
        throw new ForbiddenError(
          "Apenas dentista ativo com CRO pode emitir receituários, atestados e termos clínicos (TCLE).",
        );
      }
    } else {
      if (
        !hasPermission(actor.user, "plans:read") ||
        !hasPermission(actor.user, "documents:read")
      ) {
        throw new ForbiddenError("Usuário sem permissão para emitir contratos odontológicos.");
      }
    }

    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== clinicId) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }

    if (data.type === "contrato") {
      if (!data.treatment_plan_id) {
        throw new ValidationError(
          "Contrato odontológico exige vínculo com um plano de tratamento aprovado.",
        );
      }
      const planDetails = await this.getPlanById(actor, data.treatment_plan_id);
      if (
        !planDetails ||
        planDetails.plan.clinic_id !== clinicId ||
        planDetails.plan.patient_id !== patientId
      ) {
        throw new NotFoundError(
          "Plano de tratamento vinculado não encontrado para este paciente nesta clínica.",
        );
      }
      if (planDetails.plan.status === "rascunho") {
        throw new ValidationError(
          "Contratos só podem ser emitidos a partir de um plano de tratamento aprovado.",
        );
      }
    } else if (data.treatment_plan_id) {
      const planDetails = await this.getPlanById(actor, data.treatment_plan_id);
      if (
        !planDetails ||
        planDetails.plan.clinic_id !== clinicId ||
        planDetails.plan.patient_id !== patientId
      ) {
        throw new NotFoundError(
          "Plano de tratamento vinculado não encontrado para este paciente nesta clínica.",
        );
      }
    }

    const created: PatientDocument = {
      id: generateUuid(),
      clinic_id: clinicId,
      patient_id: patientId,
      author_id: actor.user.id,
      treatment_plan_id: data.treatment_plan_id,
      type: data.type,
      title: data.title,
      body: data.body,
      metadata: data.metadata
        ? {
            prescription_items: data.metadata.prescription_items?.map((item) => ({ ...item })),
            certificate_days: data.metadata.certificate_days,
            certificate_period: data.metadata.certificate_period,
            cid_code: data.metadata.cid_authorized ? data.metadata.cid_code : undefined,
            cid_authorized: data.metadata.cid_authorized,
          }
        : undefined,
      created_at: this.nowProvider().toISOString(),
    };

    this.documents.push(cloneDocument(created));
    return cloneDocument(created);
  }
}

export function createInMemoryDocumentsRepository(
  options?: InMemoryDocumentsRepositoryOptions,
): DocumentsRepository {
  return new InMemoryDocumentsRepository(options);
}

export const documentsRepository: DocumentsRepository = new InMemoryDocumentsRepository();
