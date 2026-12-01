import { z } from "zod";
import { isToothFDI, type PatientImageCategory, type ToothFDI } from "@/shared/types/domain";
import { getTodayLocalDate } from "@/shared/lib/date";
import { localDateSchema } from "@/shared/lib/validation";

export const PATIENT_IMAGE_CATEGORIES = [
  "radiografia_periapical",
  "radiografia_panoramica",
  "tomografia",
  "foto_intraoral",
  "foto_extraoral",
  "outro",
] as const;

export const PATIENT_IMAGE_CATEGORY_LABELS: Record<PatientImageCategory, string> = {
  radiografia_periapical: "Radiografia Periapical",
  radiografia_panoramica: "Radiografia Panorâmica",
  tomografia: "Tomografia",
  foto_intraoral: "Foto Intraoral",
  foto_extraoral: "Foto Extraoral",
  outro: "Outro exame visual",
};

export const ALLOWED_PATIENT_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

export const MAX_PATIENT_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

export const createPatientImageSchema = z.object({
  category: z.enum(PATIENT_IMAGE_CATEGORIES),
  title: z
    .string()
    .trim()
    .min(2, "Informe um título para o exame (mínimo 2 caracteres)")
    .max(120, "Título deve ter no máximo 120 caracteres"),
  exam_date: localDateSchema.refine(
    (value) => value <= getTodayLocalDate(),
    "Data do exame não pode ser futura",
  ),
  tooth_fdi: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .refine(
      (value) => !value || isToothFDI(value),
      "Código dentário FDI inválido (use 11–48 ou 51–85)",
    )
    .transform((value) => value as ToothFDI | undefined),
  file_name: z.string().trim().min(1, "Nome do arquivo é obrigatório").max(180),
  mime_type: z
    .string()
    .trim()
    .refine(
      (value) => (ALLOWED_PATIENT_IMAGE_MIMES as readonly string[]).includes(value.toLowerCase()),
      "Formato não suportado. Use PNG, JPG, WEBP ou SVG.",
    ),
  size_bytes: z
    .number()
    .int()
    .positive("O arquivo de imagem não pode estar vazio")
    .max(MAX_PATIENT_IMAGE_BYTES, "A imagem deve ter no máximo 8 MB"),
  data_url: z
    .string()
    .trim()
    .refine(
      (value) => /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(value),
      "Conteúdo da imagem inválido (esperado Data URL de imagem).",
    ),
  notes: z
    .string()
    .trim()
    .max(600, "Observações devem ter no máximo 600 caracteres")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export type CreatePatientImageInput = z.input<typeof createPatientImageSchema>;

export const archivePatientImageSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Informe o motivo do arquivamento (mínimo 3 caracteres)")
    .max(240, "Motivo deve ter no máximo 240 caracteres"),
});

export type ArchivePatientImageInput = z.input<typeof archivePatientImageSchema>;
