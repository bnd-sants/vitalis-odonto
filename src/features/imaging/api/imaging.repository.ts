import type { ID, Patient, PatientImage, PatientImageCategory, User } from "@/shared/types/domain";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  REPOSITORY_MODE,
  ValidationError,
} from "@/shared/api/client";
import { hasPermission } from "@/features/auth";
import { patientsRepository } from "@/features/patients";
import {
  archivePatientImageSchema,
  createPatientImageSchema,
  type ArchivePatientImageInput,
  type CreatePatientImageInput,
} from "@/features/imaging/schemas/imaging.schema";

export const IMAGING_REPOSITORY_MODE = REPOSITORY_MODE;

export interface ImagingActor {
  user: Pick<User, "id" | "clinic_id" | "roles" | "cro" | "active">;
}

export interface ListPatientImagesParams {
  includeArchived?: boolean;
  category?: PatientImageCategory | "all";
}

/**
 * Clinical imaging repository contract (no hard delete; archiving preserves audit trail).
 */
export interface ImagingRepository {
  listByPatient(
    actor: ImagingActor,
    patientId: ID,
    params?: ListPatientImagesParams,
  ): Promise<PatientImage[]>;
  create(actor: ImagingActor, patientId: ID, input: CreatePatientImageInput): Promise<PatientImage>;
  archive(
    actor: ImagingActor,
    patientId: ID,
    imageId: ID,
    input: ArchivePatientImageInput,
  ): Promise<PatientImage>;
}

function cloneImage(image: PatientImage): PatientImage {
  return { ...image };
}

function generateUuid(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface InMemoryImagingRepositoryOptions {
  initialImages?: readonly PatientImage[];
  getPatientById?: (actor: ImagingActor, patientId: ID) => Promise<Patient | null>;
  nowProvider?: () => Date;
}

export class InMemoryImagingRepository implements ImagingRepository {
  private readonly records: PatientImage[];
  private readonly getPatientById: (actor: ImagingActor, patientId: ID) => Promise<Patient | null>;
  private readonly nowProvider: () => Date;

  constructor(options: InMemoryImagingRepositoryOptions = {}) {
    this.records = (options.initialImages ?? []).map(cloneImage);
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

  private assertClinicalAccess(actor: ImagingActor): void {
    if (!hasPermission(actor.user, "clinical:access")) {
      throw new ForbiddenError(
        "Acesso restrito a dentistas ativos com CRO para exames e imagens clínicas.",
      );
    }
  }

  private async assertPatientInClinic(actor: ImagingActor, patientId: ID): Promise<Patient> {
    const patient = await this.getPatientById(actor, patientId);
    if (!patient || patient.clinic_id !== actor.user.clinic_id) {
      throw new NotFoundError("Paciente não encontrado nesta clínica.");
    }
    return patient;
  }

  async listByPatient(
    actor: ImagingActor,
    patientId: ID,
    params: ListPatientImagesParams = {},
  ): Promise<PatientImage[]> {
    this.assertClinicalAccess(actor);
    await this.assertPatientInClinic(actor, patientId);

    const includeArchived = Boolean(params.includeArchived);
    const categoryFilter = params.category ?? "all";

    return this.records
      .filter((item) => {
        if (item.clinic_id !== actor.user.clinic_id || item.patient_id !== patientId) {
          return false;
        }
        if (!includeArchived && !item.active) {
          return false;
        }
        if (categoryFilter !== "all" && item.category !== categoryFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const byExamDate = b.exam_date.localeCompare(a.exam_date);
        if (byExamDate !== 0) {
          return byExamDate;
        }
        return b.created_at.localeCompare(a.created_at);
      })
      .map(cloneImage);
  }

  async create(
    actor: ImagingActor,
    patientId: ID,
    input: CreatePatientImageInput,
  ): Promise<PatientImage> {
    this.assertClinicalAccess(actor);
    await this.assertPatientInClinic(actor, patientId);

    const parsed = createPatientImageSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Dados da imagem inválidos.");
    }

    const nowIso = this.nowProvider().toISOString();
    const created: PatientImage = {
      id: generateUuid(),
      clinic_id: actor.user.clinic_id,
      patient_id: patientId,
      author_id: actor.user.id,
      category: parsed.data.category,
      title: parsed.data.title,
      exam_date: parsed.data.exam_date,
      tooth_fdi: parsed.data.tooth_fdi,
      file_name: parsed.data.file_name,
      mime_type: parsed.data.mime_type.toLowerCase(),
      size_bytes: parsed.data.size_bytes,
      data_url: parsed.data.data_url,
      notes: parsed.data.notes,
      active: true,
      created_at: nowIso,
    };

    this.records.push(created);
    return cloneImage(created);
  }

  async archive(
    actor: ImagingActor,
    patientId: ID,
    imageId: ID,
    input: ArchivePatientImageInput,
  ): Promise<PatientImage> {
    this.assertClinicalAccess(actor);
    await this.assertPatientInClinic(actor, patientId);

    const parsed = archivePatientImageSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Motivo de arquivamento inválido.",
      );
    }

    const index = this.records.findIndex(
      (item) =>
        item.id === imageId &&
        item.clinic_id === actor.user.clinic_id &&
        item.patient_id === patientId,
    );
    if (index === -1) {
      throw new NotFoundError("Exame de imagem não encontrado para este paciente.");
    }

    const current = this.records[index];
    if (!current.active) {
      throw new ConflictError("Este exame já foi arquivado anteriormente.");
    }

    const updated: PatientImage = {
      ...current,
      active: false,
      archived_at: this.nowProvider().toISOString(),
      archived_by: actor.user.id,
      archive_reason: parsed.data.reason,
    };

    this.records[index] = updated;
    return cloneImage(updated);
  }
}

export function createInMemoryImagingRepository(
  options: InMemoryImagingRepositoryOptions = {},
): InMemoryImagingRepository {
  return new InMemoryImagingRepository(options);
}

export const imagingRepository: ImagingRepository = new InMemoryImagingRepository();
