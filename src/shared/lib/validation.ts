import { z } from "zod";
import { isToothFDI, type Cents, type ToothFDI } from "@/shared/types/domain";
import { getTodayLocalDate, isMinor, isValidLocalDate } from "@/shared/lib/date";
import { isValidCents } from "@/shared/lib/money";
import { normalizePhoneToE164 } from "@/shared/lib/phone";

/** Validate Brazilian CPF check digits (expects 11 digits after stripping punctuation). */
export function isValidCPF(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  const calcDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += Number(digits[i]) * (length + 1 - i);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  return calcDigit(9) === Number(digits[9]) && calcDigit(10) === Number(digits[10]);
}

/** Normalize CPF to 11 plain digits or `undefined` when empty. */
export function normalizeCPF(raw?: string | null): string | undefined {
  if (!raw) {
    return undefined;
  }
  const digits = raw.replace(/\D/g, "");
  return digits.length > 0 ? digits : undefined;
}

/** Format 11-digit CPF as `000.000.000-00`. */
export function formatCPF(cpf: string): string {
  const digits = cpf.replace(/\D/g, "");
  if (digits.length !== 11) {
    return cpf;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export const centsSchema = z
  .number({ invalid_type_error: "Valor em centavos deve ser numérico" })
  .refine(isValidCents, "Valor monetário deve ser inteiro não negativo em centavos")
  .transform((n) => n as Cents);

export const toothFdiSchema = z
  .string()
  .trim()
  .refine(isToothFDI, "Código dentário FDI inválido (use 11–48 ou 51–85)")
  .transform((v) => v as ToothFDI);

export const localDateSchema = z
  .string()
  .trim()
  .refine(isValidLocalDate, "Data inválida (formato esperado: AAAA-MM-DD)");

export const birthDateSchema = localDateSchema.refine(
  (date) => date <= getTodayLocalDate(),
  "Data de nascimento não pode ser futura",
);

export const phoneInputSchema = z
  .string()
  .trim()
  .min(1, "Telefone é obrigatório")
  .transform((val, ctx) => {
    const normalized = normalizePhoneToE164(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Telefone inválido. Informe DDD + número (ex.: (11) 98765-4321 ou +5511987654321)",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const optionalCpfSchema = z
  .string()
  .optional()
  .transform((val) => normalizeCPF(val))
  .refine((digits) => !digits || isValidCPF(digits), "CPF inválido");

export const guardianSchema = z.object({
  full_name: z.string().trim().min(3, "Nome do responsável deve ter ao menos 3 caracteres"),
  relationship: z.string().trim().min(2, "Informe o vínculo/parentesco do responsável"),
  phone_e164: phoneInputSchema,
  cpf: optionalCpfSchema,
});

export const userRoleSchema = z.enum(["dentista", "recepcionista", "gestor"]);

export const patientTagCodeSchema = z.enum([
  "ortodontia",
  "prioridade",
  "atencao_especial",
  "retorno",
  "pendencia_financeira",
  "implante_protese",
]);

export const patientInputSchema = z
  .object({
    full_name: z.string().trim().min(3, "Nome completo deve ter ao menos 3 caracteres"),
    cpf: optionalCpfSchema,
    birth_date: birthDateSchema,
    phone_e164: phoneInputSchema,
    email: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine((v) => !v || z.string().email().safeParse(v).success, "E-mail inválido"),
    address: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    requires_guardian: z.boolean().optional().default(false),
    guardian: z
      .object({
        full_name: z.string().trim().optional().default(""),
        relationship: z.string().trim().optional().default(""),
        phone_e164: z.string().trim().optional().default(""),
        cpf: z.string().optional().default(""),
      })
      .optional(),
    tags: z
      .array(patientTagCodeSchema)
      .optional()
      .transform((list) => {
        if (!list || list.length === 0) {
          return undefined;
        }
        return Array.from(new Set(list));
      }),
    quick_notes: z
      .string()
      .trim()
      .max(1000, "Bloco de notas rápido deve ter no máximo 1000 caracteres")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    referral_source: z
      .string()
      .trim()
      .max(120, "Origem do paciente deve ter no máximo 120 caracteres")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    next_recall_date: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine(
        (v) => !v || isValidLocalDate(v),
        "Data do próximo retorno inválida (formato esperado: AAAA-MM-DD)",
      ),
    active: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    const minor = isValidLocalDate(data.birth_date) && isMinor(data.birth_date);
    const guardianRequired = minor || data.requires_guardian;

    if (!guardianRequired) {
      return;
    }

    if (!data.guardian) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["guardian", "full_name"],
        message: "Responsável legal é obrigatório para menor de idade ou paciente incapaz",
      });
      return;
    }

    const parsedGuardian = guardianSchema.safeParse(data.guardian);
    if (!parsedGuardian.success) {
      for (const issue of parsedGuardian.error.issues) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardian", ...issue.path],
          message: issue.message,
        });
      }
    }
  })
  .transform((data) => {
    const minor = isMinor(data.birth_date);
    const guardianRequired = minor || data.requires_guardian;
    const guardian =
      guardianRequired && data.guardian ? guardianSchema.parse(data.guardian) : undefined;

    return {
      full_name: data.full_name,
      cpf: data.cpf,
      birth_date: data.birth_date,
      phone_e164: data.phone_e164,
      email: data.email,
      address: data.address,
      guardian,
      tags: data.tags,
      quick_notes: data.quick_notes,
      referral_source: data.referral_source,
      next_recall_date: data.next_recall_date,
      active: data.active,
    };
  });

export type PatientInput = z.input<typeof patientInputSchema>;
export type ValidatedPatientPayload = z.output<typeof patientInputSchema>;
