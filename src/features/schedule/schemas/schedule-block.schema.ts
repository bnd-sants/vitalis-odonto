import { z } from "zod";
import type { LocalDate, ScheduleBlockRecurrence, ScheduleBlockTone } from "@/shared/types/domain";
import { isValidLocalDate } from "@/shared/lib/date";
import { localDateSchema } from "@/shared/lib/validation";
import {
  isValidTimeHHmm,
  localDateTimeToUtcIso,
  utcIsoToLocalParts,
} from "@/features/schedule/lib/schedule-time";

export const SCHEDULE_BLOCK_RECURRENCE_LABELS: Record<ScheduleBlockRecurrence, string> = {
  none: "Não repete",
  daily: "Diariamente",
  weekly: "Semanalmente",
};

export const SCHEDULE_BLOCK_TONE_LABELS: Record<ScheduleBlockTone, string> = {
  slate: "Neutro (Cinza)",
  amber: "Aviso (Âmbar)",
  blue: "Informativo (Azul)",
  rose: "Restrição (Rosa)",
  emerald: "Equipe (Verde)",
};

export const scheduleBlockRecurrenceSchema = z.enum(["none", "daily", "weekly"]);
export const scheduleBlockToneSchema = z.enum(["slate", "amber", "blue", "rose", "emerald"]);

function isIsoDateTime(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

const optionalTrimmedId = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const optionalTrimmedNotes = z
  .string()
  .trim()
  .max(300, "Observações muito longas (máx. 300 caracteres).")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const optionalLocalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine(
    (value) => !value || isValidLocalDate(value),
    "Data final inválida (formato AAAA-MM-DD).",
  );

export const scheduleBlockCreateInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Informe um título com ao menos 2 caracteres para o bloqueio.")
      .max(80, "Título muito longo (máx. 80 caracteres)."),
    dentist_id: optionalTrimmedId,
    chair_id: optionalTrimmedId,
    starts_at: z.string().trim().refine(isIsoDateTime, "Horário de início inválido."),
    ends_at: z.string().trim().refine(isIsoDateTime, "Horário de término inválido."),
    recurrence: scheduleBlockRecurrenceSchema.default("none"),
    recurrence_until: optionalLocalDate,
    color_tone: scheduleBlockToneSchema.default("slate"),
    notes: optionalTrimmedNotes,
  })
  .superRefine((data, ctx) => {
    const startMs = Date.parse(data.starts_at);
    const endMs = Date.parse(data.ends_at);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ends_at"],
        message: "O horário de término deve ser posterior ao início.",
      });
    }

    if (
      data.recurrence !== "none" &&
      data.recurrence_until &&
      !Number.isNaN(startMs) &&
      isValidLocalDate(data.recurrence_until)
    ) {
      const startDate = utcIsoToLocalParts(data.starts_at).date;
      if (data.recurrence_until < startDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recurrence_until"],
          message: "A data limite da recorrência não pode ser anterior ao início do bloqueio.",
        });
      }
    }
  });

export type ScheduleBlockCreateInput = z.input<typeof scheduleBlockCreateInputSchema>;

export const scheduleBlockFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Informe um título com ao menos 2 caracteres para o bloqueio.")
      .max(80, "Título muito longo (máx. 80 caracteres)."),
    dentist_id: z.string(),
    chair_id: z.string(),
    date: localDateSchema,
    start_time: z.string().trim().refine(isValidTimeHHmm, "Horário de início inválido (HH:mm)."),
    end_time: z.string().trim().refine(isValidTimeHHmm, "Horário de término inválido (HH:mm)."),
    recurrence: scheduleBlockRecurrenceSchema,
    recurrence_until: z.string(),
    color_tone: scheduleBlockToneSchema,
    notes: z.string().max(300, "Observações muito longas (máx. 300 caracteres)."),
  })
  .superRefine((data, ctx) => {
    if (
      isValidLocalDate(data.date) &&
      isValidTimeHHmm(data.start_time) &&
      isValidTimeHHmm(data.end_time)
    ) {
      const startMs = Date.parse(localDateTimeToUtcIso(data.date, data.start_time));
      const endMs = Date.parse(localDateTimeToUtcIso(data.date, data.end_time));
      if (endMs <= startMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["end_time"],
          message: "O horário de término deve ser posterior ao início.",
        });
      }
    }

    const until = data.recurrence_until.trim();
    if (data.recurrence !== "none" && until.length > 0) {
      if (!isValidLocalDate(until)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recurrence_until"],
          message: "Data limite inválida (formato AAAA-MM-DD).",
        });
      } else if (isValidLocalDate(data.date) && until < data.date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recurrence_until"],
          message: "A data limite da recorrência não pode ser anterior ao início do bloqueio.",
        });
      }
    }
  });

export type ScheduleBlockFormValues = z.infer<typeof scheduleBlockFormSchema>;

export function defaultScheduleBlockFormValues(
  date: LocalDate,
  defaultDentistId = "all",
): ScheduleBlockFormValues {
  return {
    title: "",
    dentist_id: defaultDentistId,
    chair_id: "all",
    date,
    start_time: "12:00",
    end_time: "13:00",
    recurrence: "none",
    recurrence_until: "",
    color_tone: "slate",
    notes: "",
  };
}
