import { z } from "zod";
import { ALLOWED_CHAIR_TURNOVER_MINUTES } from "@/shared/api/demo-directory-store";

export const userRoleSchema = z.enum(["dentista", "recepcionista", "gestor"]);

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
