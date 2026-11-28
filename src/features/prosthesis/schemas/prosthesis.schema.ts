import { z } from "zod";
import {
  isToothFDI,
  type Cents,
  type LocalDate,
  type ProsthesisOrderStatus,
  type ToothFDI,
} from "@/shared/types/domain";
import { isValidLocalDate } from "@/shared/lib/date";
import { parseBRLToCents } from "@/shared/lib/money";
import { centsSchema } from "@/shared/lib/validation";

export const PROSTHESIS_ORDER_STATUSES: readonly ProsthesisOrderStatus[] = [
  "solicitacao",
  "enviado_laboratorio",
  "retornado_clinica",
  "instalado",
] as const;

export const PROSTHESIS_STATUS_LABELS: Record<ProsthesisOrderStatus, string> = {
  solicitacao: "Solicitação",
  enviado_laboratorio: "Enviado ao laboratório",
  retornado_clinica: "Retornado à clínica",
  instalado: "Instalado",
};

export const PROSTHESIS_TYPE_PRESETS: readonly string[] = [
  "Coroa em Zircônia",
  "Coroa Metalocerâmica",
  "Coroa E-max",
  "Prótese sobre Implante",
  "Prótese Parcial Removível (PPR)",
  "Prótese Total",
  "Faceta / Lente de Contato",
  "Placa Miorrelaxante",
  "Coroa Provisória",
] as const;

export const prosthesisOrderStatusSchema = z.enum([
  "solicitacao",
  "enviado_laboratorio",
  "retornado_clinica",
  "instalado",
]);

const optionalTrimmedIdSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const optionalToothFdiSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine(
    (value) => !value || isToothFDI(value),
    "Código dentário FDI inválido (use 11–48 ou 51–85).",
  )
  .transform((value) => value as ToothFDI | undefined);

const optionalLocalDateSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine(
    (value) => !value || isValidLocalDate(value),
    "Previsão de entrega inválida (formato esperado: AAAA-MM-DD).",
  )
  .transform((value) => value as LocalDate | undefined);

export const prosthesisOrderInputSchema = z.object({
  patient_id: z.string().trim().min(1, "Selecione o paciente."),
  dentist_id: z.string().trim().min(1, "Selecione o dentista responsável."),
  treatment_plan_id: optionalTrimmedIdSchema,
  treatment_item_id: optionalTrimmedIdSchema,
  tooth_fdi: optionalToothFdiSchema,
  procedure_name: z
    .string()
    .trim()
    .min(3, "Informe o procedimento (mínimo 3 caracteres).")
    .max(160, "Nome do procedimento deve ter no máximo 160 caracteres."),
  prosthesis_type: z
    .string()
    .trim()
    .min(2, "Informe o tipo de prótese.")
    .max(100, "Tipo de prótese deve ter no máximo 100 caracteres."),
  laboratory_name: z
    .string()
    .trim()
    .min(2, "Informe o nome do laboratório.")
    .max(120, "Nome do laboratório deve ter no máximo 120 caracteres."),
  shade: z
    .string()
    .trim()
    .max(40, "Cor/escala deve ter no máximo 40 caracteres.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  cost_cents: centsSchema.optional(),
  due_date: optionalLocalDateSchema,
  notes: z
    .string()
    .trim()
    .max(1000, "Observações devem ter no máximo 1000 caracteres.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export type ProsthesisOrderInput = z.input<typeof prosthesisOrderInputSchema>;
export type ValidatedProsthesisOrderInput = z.output<typeof prosthesisOrderInputSchema>;

export const prosthesisOrderFormSchema = z.object({
  patient_id: z.string().trim().min(1, "Selecione o paciente."),
  dentist_id: z.string().trim().min(1, "Selecione o dentista responsável."),
  tooth_fdi: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || isToothFDI(value),
      "Código dentário FDI inválido (use 11–48 ou 51–85).",
    ),
  procedure_name: z
    .string()
    .trim()
    .min(3, "Informe o procedimento (mínimo 3 caracteres).")
    .max(160, "Nome do procedimento deve ter no máximo 160 caracteres."),
  prosthesis_type: z
    .string()
    .trim()
    .min(2, "Informe o tipo de prótese.")
    .max(100, "Tipo de prótese deve ter no máximo 100 caracteres."),
  laboratory_name: z
    .string()
    .trim()
    .min(2, "Informe o nome do laboratório.")
    .max(120, "Nome do laboratório deve ter no máximo 120 caracteres."),
  shade: z.string().trim().max(40, "Cor/escala deve ter no máximo 40 caracteres."),
  cost_brl: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || parseBRLToCents(value) !== null,
      "Custo inválido. Informe um valor em reais (ex.: 420,00).",
    ),
  due_date: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || isValidLocalDate(value),
      "Previsão de entrega inválida (AAAA-MM-DD).",
    ),
  notes: z.string().trim().max(1000, "Observações devem ter no máximo 1000 caracteres."),
});

export type ProsthesisOrderFormValues = z.infer<typeof prosthesisOrderFormSchema>;

export function defaultProsthesisOrderFormValues(defaultDentistId = ""): ProsthesisOrderFormValues {
  return {
    patient_id: "",
    dentist_id: defaultDentistId,
    tooth_fdi: "",
    procedure_name: "",
    prosthesis_type: "",
    laboratory_name: "",
    shade: "",
    cost_brl: "",
    due_date: "",
    notes: "",
  };
}

export function formValuesToProsthesisOrderInput(
  values: ProsthesisOrderFormValues,
  links?: { treatment_plan_id?: string; treatment_item_id?: string },
): ProsthesisOrderInput {
  const parsedCost: Cents | undefined =
    values.cost_brl.trim().length > 0 ? (parseBRLToCents(values.cost_brl) ?? undefined) : undefined;

  return {
    patient_id: values.patient_id.trim(),
    dentist_id: values.dentist_id.trim(),
    treatment_plan_id: links?.treatment_plan_id,
    treatment_item_id: links?.treatment_item_id,
    tooth_fdi: values.tooth_fdi.trim() || undefined,
    procedure_name: values.procedure_name.trim(),
    prosthesis_type: values.prosthesis_type.trim(),
    laboratory_name: values.laboratory_name.trim(),
    shade: values.shade.trim() || undefined,
    cost_cents: parsedCost,
    due_date: values.due_date.trim() || undefined,
    notes: values.notes.trim() || undefined,
  };
}
