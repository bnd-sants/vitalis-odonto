import { z } from "zod";
import type { Anamnesis } from "@/shared/types/domain";

export const triStateSchema = z.enum(["sim", "nao", "desconhecido"]);
export const pregnancyStatusSchema = z.enum(["sim", "nao", "desconhecido", "nao_se_aplica"]);

const optionalTrimmed = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const allergyInputSchema = z.object({
  substance: z.string().trim().min(2, "Informe a substância da alergia."),
  reaction: optionalTrimmed,
  active: z.boolean(),
});

export const medicationInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do medicamento."),
  dosage: optionalTrimmed,
  active: z.boolean(),
});

export const anamnesisInputSchema = z.object({
  chief_complaint: z.string().trim().min(3, "Descreva a queixa principal (mínimo 3 caracteres)."),
  allergies: z.array(allergyInputSchema),
  medications: z.array(medicationInputSchema),
  hypertension: triStateSchema,
  diabetes: triStateSchema,
  uses_anticoagulants: triStateSchema,
  pregnancy: pregnancyStatusSchema,
  medical_history: optionalTrimmed,
  dental_history: optionalTrimmed,
  notes: optionalTrimmed,
});

export const anamnesisFormSchema = z.object({
  chief_complaint: z.string().trim().min(3, "Descreva a queixa principal (mínimo 3 caracteres)."),
  allergies: z.array(
    z.object({
      substance: z.string().trim().min(2, "Informe a substância da alergia."),
      reaction: z.string(),
      active: z.boolean(),
    }),
  ),
  medications: z.array(
    z.object({
      name: z.string().trim().min(2, "Informe o nome do medicamento."),
      dosage: z.string(),
      active: z.boolean(),
    }),
  ),
  hypertension: triStateSchema,
  diabetes: triStateSchema,
  uses_anticoagulants: triStateSchema,
  pregnancy: pregnancyStatusSchema,
  medical_history: z.string(),
  dental_history: z.string(),
  notes: z.string(),
});

export type AnamnesisCreateInput = z.input<typeof anamnesisInputSchema>;
export type AnamnesisFormValues = z.infer<typeof anamnesisFormSchema>;

/** Populate form defaults from current anamnesis, defaulting unknown states to `desconhecido` (PR-02). */
export function anamnesisToFormValues(anamnesis?: Anamnesis | null): AnamnesisFormValues {
  if (!anamnesis) {
    return {
      chief_complaint: "",
      allergies: [],
      medications: [],
      hypertension: "desconhecido",
      diabetes: "desconhecido",
      uses_anticoagulants: "desconhecido",
      pregnancy: "desconhecido",
      medical_history: "",
      dental_history: "",
      notes: "",
    };
  }

  return {
    chief_complaint: anamnesis.chief_complaint,
    allergies: anamnesis.allergies.map((a) => ({
      substance: a.substance,
      reaction: a.reaction ?? "",
      active: a.active,
    })),
    medications: anamnesis.medications.map((m) => ({
      name: m.name,
      dosage: m.dosage ?? "",
      active: m.active,
    })),
    hypertension: anamnesis.hypertension,
    diabetes: anamnesis.diabetes,
    uses_anticoagulants: anamnesis.uses_anticoagulants,
    pregnancy: anamnesis.pregnancy,
    medical_history: anamnesis.medical_history ?? "",
    dental_history: anamnesis.dental_history ?? "",
    notes: anamnesis.notes ?? "",
  };
}
