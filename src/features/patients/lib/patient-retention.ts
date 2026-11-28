import type { Appointment, AppointmentStatus, LocalDate, Patient } from "@/shared/types/domain";
import {
  addMonthsToLocalDate,
  getTodayLocalDate,
  isoToLocalDate,
  isValidLocalDate,
  parseLocalDateParts,
} from "@/shared/lib/date";
import { getOperationalPhone, normalizePhoneToE164 } from "@/shared/lib/phone";

const OCCUPYING_APPOINTMENT_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
  "agendado",
  "confirmado",
  "em_atendimento",
]);

export interface MonthlyBirthdayItem {
  patient: Patient;
  day: number;
  month: number;
  ageTurning: number;
  isToday: boolean;
}

export type PendingRecallReason = "scheduled_recall" | "inactive_since_last_visit" | "both";

export interface PendingRecallItem {
  patient: Patient;
  reason: PendingRecallReason;
  nextRecallDate?: LocalDate;
  lastCompletedDate?: LocalDate;
  referenceDate: LocalDate;
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  const first = trimmed.split(/\s+/)[0];
  return first || trimmed;
}

function resolveRetentionPhoneDigits(
  patient: Pick<Patient, "birth_date" | "phone_e164" | "guardian">,
): string {
  const rawPhone = getOperationalPhone(patient);
  const normalizedPhone = normalizePhoneToE164(rawPhone) ?? rawPhone;
  const digits = normalizedPhone.replace(/\D/g, "");
  if (!digits) {
    throw new Error("Telefone operacional inválido para WhatsApp.");
  }
  return digits;
}

/**
 * Seleciona pacientes ativos com aniversário no mês de `todayLocalDate`,
 * ordenados por dia do mês e sinalizando aniversariantes do dia (`isToday`).
 */
export function selectMonthlyBirthdays(
  patients: readonly Patient[],
  todayLocalDate: LocalDate = getTodayLocalDate(),
): MonthlyBirthdayItem[] {
  const todayParts = parseLocalDateParts(todayLocalDate);
  if (!todayParts) {
    return [];
  }

  const result: MonthlyBirthdayItem[] = [];
  for (const patient of patients) {
    if (!patient.active) {
      continue;
    }
    const birthParts = parseLocalDateParts(patient.birth_date);
    if (!birthParts || birthParts.month !== todayParts.month) {
      continue;
    }
    result.push({
      patient,
      day: birthParts.day,
      month: birthParts.month,
      ageTurning: Math.max(0, todayParts.year - birthParts.year),
      isToday: birthParts.day === todayParts.day,
    });
  }

  return result.sort((a, b) => {
    if (a.day !== b.day) {
      return a.day - b.day;
    }
    return a.patient.full_name.localeCompare(b.patient.full_name, "pt-BR");
  });
}

/**
 * Seleciona pacientes ativos com retorno pendente:
 * - `next_recall_date <= todayLocalDate`, OU
 * - última consulta `concluido` há `>= monthsThreshold` meses (padrão: 6),
 * desde que não possuam nova consulta ocupante futura (`>= todayLocalDate`).
 */
export function selectPendingRecalls(
  patients: readonly Patient[],
  appointments: readonly Appointment[],
  todayLocalDate: LocalDate = getTodayLocalDate(),
  monthsThreshold = 6,
): PendingRecallItem[] {
  if (!isValidLocalDate(todayLocalDate)) {
    return [];
  }

  const lastCompletedByPatientKey = new Map<string, LocalDate>();
  const hasFutureOccupyingByPatientKey = new Set<string>();

  for (const appointment of appointments) {
    let apptDate: LocalDate;
    try {
      apptDate = isoToLocalDate(appointment.starts_at);
    } catch {
      continue;
    }

    const key = `${appointment.clinic_id}:${appointment.patient_id}`;

    if (OCCUPYING_APPOINTMENT_STATUSES.has(appointment.status) && apptDate >= todayLocalDate) {
      hasFutureOccupyingByPatientKey.add(key);
    }

    if (appointment.status === "concluido" && apptDate <= todayLocalDate) {
      const currentLast = lastCompletedByPatientKey.get(key);
      if (!currentLast || apptDate > currentLast) {
        lastCompletedByPatientKey.set(key, apptDate);
      }
    }
  }

  const result: PendingRecallItem[] = [];

  for (const patient of patients) {
    if (!patient.active) {
      continue;
    }

    const key = `${patient.clinic_id}:${patient.id}`;
    if (hasFutureOccupyingByPatientKey.has(key)) {
      continue;
    }

    const validNextRecall =
      patient.next_recall_date && isValidLocalDate(patient.next_recall_date)
        ? patient.next_recall_date
        : undefined;
    const isScheduledRecallDue = Boolean(validNextRecall && validNextRecall <= todayLocalDate);

    const lastCompletedDate = lastCompletedByPatientKey.get(key);
    const visitDueDate = lastCompletedDate
      ? addMonthsToLocalDate(lastCompletedDate, monthsThreshold)
      : undefined;
    const isLastVisitOverdue = Boolean(visitDueDate && visitDueDate <= todayLocalDate);

    if (!isScheduledRecallDue && !isLastVisitOverdue) {
      continue;
    }

    let reason: PendingRecallReason;
    let referenceDate: LocalDate;

    if (isScheduledRecallDue && isLastVisitOverdue && validNextRecall && visitDueDate) {
      reason = "both";
      referenceDate = validNextRecall <= visitDueDate ? validNextRecall : visitDueDate;
    } else if (isScheduledRecallDue && validNextRecall) {
      reason = "scheduled_recall";
      referenceDate = validNextRecall;
    } else {
      reason = "inactive_since_last_visit";
      referenceDate = visitDueDate!;
    }

    result.push({
      patient,
      reason,
      nextRecallDate: validNextRecall,
      lastCompletedDate,
      referenceDate,
    });
  }

  return result.sort((a, b) => {
    if (a.referenceDate !== b.referenceDate) {
      return a.referenceDate.localeCompare(b.referenceDate);
    }
    return a.patient.full_name.localeCompare(b.patient.full_name, "pt-BR");
  });
}

/**
 * Monta mensagem de felicitação de aniversário estritamente sem dados clínicos.
 */
export function buildBirthdayWhatsAppMessage(
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
  clinicName: string,
): string {
  const safeClinic = clinicName.trim() || "nossa clínica";
  const firstName = getFirstName(patient.full_name);

  if (patient.guardian?.phone_e164) {
    const guardianName = patient.guardian.full_name.trim() || "Responsável";
    return `Olá, ${guardianName}! A equipe da ${safeClinic} deseja um feliz aniversário para ${firstName}, com muita saúde e sorrisos!`;
  }

  return `Olá, ${firstName}! A equipe da ${safeClinic} deseja um feliz aniversário, com muita saúde e sorrisos!`;
}

/**
 * Gera link manual `https://wa.me/<digitos>?text=...` para felicitar aniversariante,
 * direcionando ao responsável quando aplicável e sem qualquer dado clínico.
 */
export function buildBirthdayWhatsAppUrl(
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
  clinicName: string,
): string {
  const digits = resolveRetentionPhoneDigits(patient);
  const message = buildBirthdayWhatsAppMessage(patient, clinicName);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Monta mensagem de lembrete de retorno periódico estritamente sem dados clínicos.
 */
export function buildRecallWhatsAppMessage(
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
  clinicName: string,
): string {
  const safeClinic = clinicName.trim() || "nossa clínica";
  const firstName = getFirstName(patient.full_name);

  if (patient.guardian?.phone_e164) {
    const guardianName = patient.guardian.full_name.trim() || "Responsável";
    return `Olá, ${guardianName}! Aqui é da ${safeClinic}. Passando para lembrar da revisão periódica de ${firstName}. Gostaria de agendar um horário?`;
  }

  return `Olá, ${firstName}! Aqui é da ${safeClinic}. Passando para lembrar da sua revisão periódica. Gostaria de agendar um horário?`;
}

/**
 * Gera link manual `https://wa.me/<digitos>?text=...` para lembrete de retorno,
 * direcionando ao responsável quando aplicável e sem qualquer dado clínico.
 */
export function buildRecallWhatsAppUrl(
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
  clinicName: string,
): string {
  const digits = resolveRetentionPhoneDigits(patient);
  const message = buildRecallWhatsAppMessage(patient, clinicName);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Constrói URL padronizada de pré-preenchimento da Agenda para retornos e próximas etapas.
 */
export function buildSchedulePrefillUrl(params: {
  patientId: string;
  dentistId?: string;
  duration?: number;
  reason?: string;
}): string {
  const parts: string[] = ["novo=1", `patientId=${encodeURIComponent(params.patientId)}`];
  if (params.dentistId) {
    parts.push(`dentistId=${encodeURIComponent(params.dentistId)}`);
  }
  if (params.duration !== undefined) {
    parts.push(`duration=${encodeURIComponent(String(params.duration))}`);
  }
  if (params.reason) {
    parts.push(`reason=${encodeURIComponent(params.reason)}`);
  }
  return `/agenda?${parts.join("&")}`;
}
