import { z } from "zod";
import type { Appointment, LocalDate } from "@/shared/types/domain";
import { getTodayLocalDate } from "@/shared/lib/date";
import { localDateSchema } from "@/shared/lib/validation";
import {
  DEFAULT_DURATION_MIN,
  DURATION_STEP_MIN,
  MAX_DURATION_MIN,
  MIN_DURATION_MIN,
  getDurationMinutes,
  isValidTimeHHmm,
  utcIsoToLocalParts,
} from "@/features/schedule/lib/schedule-time";

function isIsoDateTime(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

function validateInterval(startsAt: string, endsAt: string, ctx: z.RefinementCtx): void {
  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return;
  }
  if (endMs <= startMs) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["ends_at"],
      message: "O horário de término deve ser posterior ao início.",
    });
    return;
  }

  const diffMin = (endMs - startMs) / 60_000;
  if (
    diffMin < MIN_DURATION_MIN ||
    diffMin > MAX_DURATION_MIN ||
    !Number.isInteger(diffMin) ||
    diffMin % DURATION_STEP_MIN !== 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["ends_at"],
      message: `A duração deve estar entre ${MIN_DURATION_MIN} e ${MAX_DURATION_MIN} minutos, em passos de ${DURATION_STEP_MIN} min.`,
    });
  }
}

const optionalTrimmedText = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const appointmentCreateInputSchema = z
  .object({
    patient_id: z.string().trim().min(1, "Selecione um paciente."),
    dentist_id: z.string().trim().min(1, "Selecione um dentista."),
    chair_id: z.string().trim().min(1, "Selecione uma cadeira."),
    starts_at: z.string().trim().refine(isIsoDateTime, "Horário de início inválido."),
    ends_at: z.string().trim().refine(isIsoDateTime, "Horário de término inválido."),
    reason: optionalTrimmedText,
    notes: optionalTrimmedText,
  })
  .superRefine((data, ctx) => validateInterval(data.starts_at, data.ends_at, ctx));

export const appointmentRescheduleInputSchema = z
  .object({
    dentist_id: z.string().trim().min(1, "Selecione um dentista."),
    chair_id: z.string().trim().min(1, "Selecione uma cadeira."),
    starts_at: z.string().trim().refine(isIsoDateTime, "Horário de início inválido."),
    ends_at: z.string().trim().refine(isIsoDateTime, "Horário de término inválido."),
    reason: optionalTrimmedText,
    notes: optionalTrimmedText,
  })
  .superRefine((data, ctx) => validateInterval(data.starts_at, data.ends_at, ctx));

export const appointmentFormSchema = z.object({
  patient_id: z.string().trim().min(1, "Selecione um paciente."),
  dentist_id: z.string().trim().min(1, "Selecione um dentista."),
  chair_id: z.string().trim().min(1, "Selecione uma cadeira."),
  date: localDateSchema,
  start_time: z.string().trim().refine(isValidTimeHHmm, "Horário inválido (HH:mm)."),
  duration_min: z
    .number()
    .int()
    .min(MIN_DURATION_MIN, `Duração mínima de ${MIN_DURATION_MIN} min.`)
    .max(MAX_DURATION_MIN, `Duração máxima de ${MAX_DURATION_MIN} min.`)
    .refine(
      (n) => n % DURATION_STEP_MIN === 0,
      `Duração deve ser múltipla de ${DURATION_STEP_MIN} minutos.`,
    ),
  reason: z.string(),
  notes: z.string(),
});

export type AppointmentCreateInput = z.input<typeof appointmentCreateInputSchema>;
export type AppointmentRescheduleInput = z.input<typeof appointmentRescheduleInputSchema>;
export type AppointmentFormValues = z.infer<typeof appointmentFormSchema>;

export interface AppointmentSlotPrefill {
  date?: LocalDate;
  startTime?: string;
  dentistId?: string;
  chairId?: string;
  patientId?: string;
  durationMin?: number;
  reason?: string;
}

export function normalizePrefillDurationMin(durationMin?: number): number {
  if (typeof durationMin !== "number" || !Number.isFinite(durationMin) || durationMin <= 0) {
    return DEFAULT_DURATION_MIN;
  }
  const snapped = Math.ceil(durationMin / DURATION_STEP_MIN) * DURATION_STEP_MIN;
  return Math.min(MAX_DURATION_MIN, Math.max(MIN_DURATION_MIN, snapped));
}

export function appointmentToFormValues(
  appointment?: Appointment | null,
  prefill?: AppointmentSlotPrefill,
): AppointmentFormValues {
  if (appointment) {
    const local = utcIsoToLocalParts(appointment.starts_at);
    const duration = getDurationMinutes(appointment.starts_at, appointment.ends_at);
    return {
      patient_id: appointment.patient_id,
      dentist_id: appointment.dentist_id,
      chair_id: appointment.chair_id,
      date: local.date,
      start_time: local.time,
      duration_min: duration >= MIN_DURATION_MIN ? duration : DEFAULT_DURATION_MIN,
      reason: appointment.reason ?? "",
      notes: appointment.notes ?? "",
    };
  }

  return {
    patient_id: prefill?.patientId ?? "",
    dentist_id: prefill?.dentistId ?? "",
    chair_id: prefill?.chairId ?? "",
    date: prefill?.date ?? getTodayLocalDate(),
    start_time:
      prefill?.startTime && isValidTimeHHmm(prefill.startTime) ? prefill.startTime : "09:00",
    duration_min: normalizePrefillDurationMin(prefill?.durationMin),
    reason: prefill?.reason ?? "",
    notes: "",
  };
}
