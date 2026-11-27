import { z } from "zod";
import { isValidLocalDate } from "@/shared/lib/date";
import { toCents } from "@/shared/lib/money";

export const paymentMethodSchema = z.enum(["pix", "cartao", "dinheiro"], {
  message: "Selecione o meio de pagamento (PIX, cartão ou dinheiro).",
});

export const transactionKindSchema = z.enum(["receita", "despesa"], {
  message: "Tipo de lançamento inválido.",
});

export const settleTransactionInputSchema = z
  .object({
    payment_method: paymentMethodSchema,
    paid_at: z
      .string()
      .datetime({ offset: true, message: "Data/hora da baixa inválida." })
      .optional(),
  })
  .strict();

export type SettleTransactionInput = z.infer<typeof settleTransactionInputSchema>;

export const createManualTransactionInputSchema = z
  .object({
    kind: transactionKindSchema,
    description: z
      .string()
      .trim()
      .min(3, "Informe uma descrição com ao menos 3 caracteres.")
      .max(200, "Descrição muito longa (máx. 200 caracteres)."),
    category: z
      .string()
      .trim()
      .min(2, "Informe a categoria do lançamento.")
      .max(80, "Categoria muito longa (máx. 80 caracteres)."),
    amount_cents: z
      .number({ message: "Informe um valor em centavos." })
      .int("O valor financeiro deve ser inteiro em centavos.")
      .positive("O valor do lançamento deve ser maior que zero.")
      .transform((val) => toCents(val)),
    due_date: z.string().refine(isValidLocalDate, "Data de vencimento inválida."),
    patient_id: z.string().trim().min(1).optional(),
    treatment_plan_id: z.string().trim().min(1).optional(),
    treatment_item_id: z.string().trim().min(1).optional(),
    mark_as_paid: z.boolean().default(false),
    payment_method: paymentMethodSchema.optional(),
    paid_at: z
      .string()
      .datetime({ offset: true, message: "Data/hora de pagamento inválida." })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mark_as_paid && !data.payment_method) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payment_method"],
        message: "Informe o meio de pagamento (PIX, cartão ou dinheiro) para baixa imediata.",
      });
    }
    if (!data.mark_as_paid && (data.payment_method !== undefined || data.paid_at !== undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payment_method"],
        message: "Lançamento pendente não deve possuir dados de pagamento.",
      });
    }
  });

export type CreateManualTransactionInput = z.input<typeof createManualTransactionInputSchema>;

export const cancelTransactionInputSchema = z.object({
  cancel_reason: z
    .string()
    .trim()
    .min(5, "Informe o motivo do cancelamento (mínimo 5 caracteres).")
    .max(300, "Motivo muito longo (máx. 300 caracteres)."),
});

export type CancelTransactionInput = z.infer<typeof cancelTransactionInputSchema>;
