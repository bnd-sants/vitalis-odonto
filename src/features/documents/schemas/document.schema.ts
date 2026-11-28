import { z } from "zod";
import type { PatientDocumentType } from "@/shared/types/domain";

export const DOCUMENT_TYPE_LABELS: Record<PatientDocumentType, string> = {
  receituario: "Receituário",
  atestado: "Atestado Odontológico",
  tcle: "Termo de Consentimento (TCLE)",
  contrato: "Contrato de Prestação de Serviços",
};

export const CLINICAL_DOCUMENT_TYPES: readonly PatientDocumentType[] = [
  "receituario",
  "atestado",
  "tcle",
] as const;

export function isClinicalDocumentType(type: PatientDocumentType): boolean {
  return type !== "contrato";
}

export const patientDocumentTypeSchema = z.enum(["receituario", "atestado", "tcle", "contrato"]);

export const prescriptionLineItemSchema = z.object({
  medication: z.string().trim().min(2, "Informe o nome do medicamento."),
  dosage: z.string().trim().min(2, "Informe a posologia / dosagem."),
  duration: z
    .string()
    .trim()
    .max(80, "Duração deve ter no máximo 80 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  instructions: z
    .string()
    .trim()
    .max(240, "Orientações devem ter no máximo 240 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const patientDocumentMetadataSchema = z.object({
  prescription_items: z.array(prescriptionLineItemSchema).optional(),
  certificate_days: z
    .number({ invalid_type_error: "Quantidade de dias deve ser numérica." })
    .int("Quantidade de dias deve ser inteira.")
    .min(1, "Informe ao menos 1 dia de afastamento.")
    .max(90, "Limite máximo de 90 dias por atestado.")
    .optional(),
  certificate_period: z
    .string()
    .trim()
    .max(120, "Período do atestado deve ter no máximo 120 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  cid_code: z
    .string()
    .trim()
    .max(20, "Código CID deve ter no máximo 20 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined)),
  cid_authorized: z.boolean().optional(),
});

export const createPatientDocumentSchema = z
  .object({
    type: patientDocumentTypeSchema,
    title: z
      .string()
      .trim()
      .min(3, "Informe o título do documento (mín. 3 caracteres).")
      .max(160, "Título deve ter no máximo 160 caracteres."),
    body: z
      .string()
      .trim()
      .min(10, "O corpo do documento deve ter ao menos 10 caracteres.")
      .max(12000, "O corpo do documento excede o limite máximo permitido."),
    treatment_plan_id: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    metadata: patientDocumentMetadataSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "receituario") {
      if (!data.metadata?.prescription_items || data.metadata.prescription_items.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["metadata", "prescription_items"],
          message: "Receituário exige ao menos um medicamento prescrito.",
        });
      }
    }

    if (data.type === "atestado") {
      const hasDays =
        typeof data.metadata?.certificate_days === "number" && data.metadata.certificate_days >= 1;
      const hasPeriod = Boolean(data.metadata?.certificate_period);
      if (!hasDays && !hasPeriod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["metadata", "certificate_days"],
          message: "Informe a quantidade de dias ou o período de comparecimento no atestado.",
        });
      }
      if (data.metadata?.cid_code && data.metadata.cid_authorized !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["metadata", "cid_authorized"],
          message: "A inclusão do CID no atestado exige autorização expressa do paciente.",
        });
      }
    }

    if (data.type === "contrato" && !data.treatment_plan_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["treatment_plan_id"],
        message: "Contrato odontológico exige vínculo com um plano de tratamento aprovado.",
      });
    }
  });

export type PrescriptionLineItemInput = z.input<typeof prescriptionLineItemSchema>;
export type CreatePatientDocumentInput = z.input<typeof createPatientDocumentSchema>;
export type ValidatedCreatePatientDocument = z.output<typeof createPatientDocumentSchema>;
