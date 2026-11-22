import { z } from "zod";

export const evolutionInputSchema = z.object({
  appointment_id: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 && v !== "none" ? v : undefined)),
  subjective: z.string().trim().min(2, "Preencha o campo Subjetivo (S) da evolução."),
  objective: z.string().trim().min(2, "Preencha o campo Objetivo (O) da evolução."),
  assessment: z.string().trim().min(2, "Preencha o campo Avaliação (A) da evolução."),
  plan: z.string().trim().min(2, "Preencha o campo Plano (P) da evolução."),
});

export const evolutionFormSchema = z.object({
  appointment_id: z.string(),
  subjective: z.string().trim().min(2, "Preencha o campo Subjetivo (S) da evolução."),
  objective: z.string().trim().min(2, "Preencha o campo Objetivo (O) da evolução."),
  assessment: z.string().trim().min(2, "Preencha o campo Avaliação (A) da evolução."),
  plan: z.string().trim().min(2, "Preencha o campo Plano (P) da evolução."),
});

export type EvolutionCreateInput = z.input<typeof evolutionInputSchema>;
export type EvolutionFormValues = z.infer<typeof evolutionFormSchema>;
