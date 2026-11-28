import { z } from "zod";
import { isToothFDI, type ToothFDI } from "@/shared/types/domain";
import { centsSchema, localDateSchema } from "@/shared/lib/validation";

export const toothFaceSchema = z.enum(["V", "L/P", "M", "D", "O/I"]);

export const draftItemInputSchema = z.object({
  id: z.string().optional(),
  odontogram_record_id: z.string().trim().optional(),
  procedure_code: z.string().trim().min(1, "Informe o código do procedimento."),
  procedure_name: z.string().trim().min(2, "Informe o nome do procedimento."),
  tooth_fdi: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine((v): v is ToothFDI | undefined => !v || isToothFDI(v), "Código FDI inválido."),
  faces: z.array(toothFaceSchema).default([]),
  quantity: z
    .number({ invalid_type_error: "Quantidade deve ser numérica." })
    .int("Quantidade deve ser inteira.")
    .positive("Quantidade deve ser maior que zero."),
  unit_price_cents: centsSchema,
  unit_cost_cents: centsSchema.optional(),
  triggers_prosthesis_lab: z.boolean().optional(),
});

export const draftPlanUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .max(120, "Título da opção deve ter no máximo 120 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  comparison_group_id: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  items: z.array(draftItemInputSchema),
  discount_cents: centsSchema,
  discount_reason: z
    .string()
    .trim()
    .max(300, "Justificativa do desconto deve ter no máximo 300 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  valid_until: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine((v) => !v || localDateSchema.safeParse(v).success, "Data de validade inválida."),
});

export const approvePlanInputSchema = z.object({
  installment_count: z
    .number()
    .int("Número de parcelas deve ser inteiro.")
    .min(1, "Mínimo de 1 parcela.")
    .max(24, "Máximo de 24 parcelas na v1."),
  first_due_date: localDateSchema,
  due_dates: z.array(localDateSchema).optional(),
  down_payment_cents: centsSchema.optional(),
  approved_item_ids: z
    .array(z.string().trim().min(1))
    .min(1, "Selecione ao menos um procedimento para aprovar.")
    .optional(),
  create_remaining_draft: z.boolean().optional(),
  discount_cents: centsSchema.optional(),
  discount_reason: z
    .string()
    .trim()
    .max(300, "Justificativa do desconto deve ter no máximo 300 caracteres.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  idempotency_key: z.string().trim().min(4, "Chave idempotente obrigatória."),
});

export const toothConditionUpdateSchema = z.enum([
  "higido",
  "cariado",
  "restaurado",
  "ausente",
  "canal_endodontia",
  "implante",
]);

export const updateItemStatusInputSchema = z.object({
  status: z.enum(["planejado", "em_execucao", "concluido", "cancelado"]),
  clinical_evolution_id: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  odontogram_update_state: toothConditionUpdateSchema.optional(),
});

export type DraftItemInput = z.input<typeof draftItemInputSchema>;
export type DraftPlanUpdateInput = z.input<typeof draftPlanUpdateSchema>;
export type ApprovePlanInput = z.input<typeof approvePlanInputSchema>;
export type UpdateItemStatusInput = z.input<typeof updateItemStatusInputSchema>;
