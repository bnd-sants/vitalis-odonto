import { z } from "zod";
import type { BasisPoints } from "@/shared/types/domain";
import { ALLOWED_CHAIR_TURNOVER_MINUTES } from "@/shared/api/demo-directory-store";
import { toCents } from "@/shared/lib/money";

export const userRoleSchema = z.enum(["dentista", "recepcionista", "gestor"]);

export const basisPointsSchema = z
  .number({ message: "Informe um percentual válido." })
  .int("O percentual deve ser um inteiro em basis points (0 a 10000).")
  .min(0, "O percentual deve estar entre 0% e 100%.")
  .max(10000, "O percentual deve estar entre 0% e 100%.");

/**
 * Parse a pt-BR or dot-decimal percentage string (e.g. "40", "3,5", "12.25") into integer
 * `BasisPoints` (0..10000) using exact string math (zero floating-point drift).
 */
export function parsePercentToBps(raw: string): BasisPoints | null {
  const cleaned = raw.replace(/%/g, "").replace(/\s+/g, "").trim();
  if (!cleaned || cleaned.startsWith("-")) {
    return null;
  }

  let normalized = cleaned;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    return null;
  }
  if (cleaned.includes(",")) {
    if (cleaned.indexOf(",") !== cleaned.lastIndexOf(",")) {
      return null;
    }
    normalized = cleaned.replace(",", ".");
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [wholePart, fracPart = ""] = normalized.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  const bps = Number(wholePart) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) {
    return null;
  }
  return bps;
}

/** Format `BasisPoints` as editable pt-BR numeric string without "%" (e.g. 350 -> "3,5", 4000 -> "40"). */
export function formatBpsToPercentInput(bps: BasisPoints): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  if (frac === 0) {
    return String(whole);
  }
  const fracStr = String(frac).padStart(2, "0").replace(/0+$/, "");
  return `${whole},${fracStr}`;
}

/** Format `BasisPoints` for pt-BR display (e.g. 350 -> "3,5%", 4000 -> "40%"). */
export function formatBpsToPercent(bps: BasisPoints): string {
  return `${formatBpsToPercentInput(bps)}%`;
}

export const chairInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe um nome com ao menos 2 caracteres para a cadeira.")
    .max(80, "Nome muito longo (máx. 80 caracteres)."),
  active: z.boolean().default(true),
  turnover_minutes: z
    .number()
    .int()
    .refine(
      (value) =>
        ALLOWED_CHAIR_TURNOVER_MINUTES.includes(
          value as (typeof ALLOWED_CHAIR_TURNOVER_MINUTES)[number],
        ),
      "Tempo de higienização deve ser 0, 10, 15, 20 ou 30 minutos.",
    )
    .default(0),
});

export type ChairWriteInput = z.input<typeof chairInputSchema>;

export const userWriteInputSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(3, "Informe o nome completo com ao menos 3 caracteres.")
      .max(120, "Nome muito longo."),
    email: z.string().trim().email("Informe um e-mail válido."),
    roles: z.array(userRoleSchema).min(1, "Selecione ao menos um papel para o usuário."),
    cro: z
      .string()
      .trim()
      .max(40, "CRO muito longo.")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    commission_rate_bps: basisPointsSchema.optional(),
    active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.roles.includes("dentista") && !data.cro) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cro"],
        message: "O CRO é obrigatório para usuários com o papel Dentista.",
      });
    }
  });

export type UserWriteInput = z.input<typeof userWriteInputSchema>;

export const catalogProcedureInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Código do procedimento deve ter ao menos 2 caracteres.")
      .max(32, "Código muito longo (máx. 32 caracteres)."),
    name: z
      .string()
      .trim()
      .min(3, "Nome do procedimento deve ter ao menos 3 caracteres.")
      .max(140, "Nome muito longo (máx. 140 caracteres)."),
    specialty: z
      .string()
      .trim()
      .min(2, "Informe a especialidade do procedimento.")
      .max(60, "Especialidade muito longa.")
      .default("Clínica Geral"),
    default_price_cents: z
      .number({ message: "Informe o preço padrão em centavos." })
      .int("Preço padrão deve ser inteiro em centavos.")
      .positive("Preço padrão deve ser maior que zero em centavos.")
      .transform((v) => toCents(v)),
    cost_cents: z
      .number({ message: "Informe o custo operacional em centavos." })
      .int("Custo deve ser inteiro em centavos.")
      .min(0, "Custo do procedimento não pode ser negativo.")
      .default(0)
      .transform((v) => toCents(v)),
    default_duration_min: z
      .number({ message: "Informe a duração padrão em minutos." })
      .int("Duração padrão deve ser inteira.")
      .min(15, "Duração padrão deve estar entre 15 e 240 min.")
      .max(240, "Duração padrão deve estar entre 15 e 240 min.")
      .refine((v) => v % 15 === 0, "Duração padrão deve ser múltipla de 15 minutos.")
      .default(30),
    requires_tooth: z.boolean().default(false),
    requires_faces: z.boolean().default(false),
    triggers_prosthesis_lab: z.boolean().default(false),
    active: z.boolean().default(true),
  })
  .transform((data) => ({
    ...data,
    requires_faces: data.requires_tooth ? data.requires_faces : false,
  }));

export type CatalogProcedureInput = z.input<typeof catalogProcedureInputSchema>;

export const financePolicyInputSchema = z.object({
  discount_audit_threshold_bps: basisPointsSchema,
  mdr_bps_by_method: z.object({
    pix: basisPointsSchema,
    cartao: basisPointsSchema,
    dinheiro: basisPointsSchema,
  }),
});

export type FinancePolicyInput = z.input<typeof financePolicyInputSchema>;
