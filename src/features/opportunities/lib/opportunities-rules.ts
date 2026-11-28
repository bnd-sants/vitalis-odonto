import type {
  Appointment,
  AppointmentStatus,
  Cents,
  ID,
  LocalDate,
  Patient,
  TreatmentPlan,
} from "@/shared/types/domain";
import {
  formatLocalDateBR,
  getTodayLocalDate,
  isoToLocalDate,
  isValidLocalDate,
  parseLocalDateParts,
} from "@/shared/lib/date";
import { toCents } from "@/shared/lib/money";
import { getOperationalPhone, normalizePhoneToE164 } from "@/shared/lib/phone";
import {
  buildRecallWhatsAppMessage,
  buildSchedulePrefillUrl,
  selectPendingRecalls,
  type PendingRecallReason,
} from "@/features/patients/lib/patient-retention";

export type OpportunityType = "orcamento_aberto" | "consulta_sem_remarcacao" | "retorno_vencido";

export const OPPORTUNITY_TYPES: readonly OpportunityType[] = [
  "orcamento_aberto",
  "consulta_sem_remarcacao",
  "retorno_vencido",
] as const;

export const DEFAULT_STALE_DRAFT_DAYS = 3;
export const STALE_DRAFT_DAY_OPTIONS = [3, 7, 15, 30] as const;

export const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  orcamento_aberto: "Orçamento em aberto",
  consulta_sem_remarcacao: "Falta / Cancelamento",
  retorno_vencido: "Retorno vencido",
};

const OCCUPYING_OR_COMPLETED_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
  "agendado",
  "confirmado",
  "em_atendimento",
  "concluido",
]);

const MISSED_OR_CANCELLED_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
  "faltou",
  "cancelado",
]);

export interface OpportunityItem {
  id: string;
  type: OpportunityType;
  clinicId: ID;
  patient: Patient;
  referenceDate: LocalDate;
  daysPending: number;
  title: string;
  summary: string;
  planId?: ID;
  planTitle?: string;
  planTotalCents?: Cents;
  appointmentId?: ID;
  appointmentStatus?: "faltou" | "cancelado";
  dentistId?: ID;
  recallReason?: PendingRecallReason;
  nextRecallDate?: LocalDate;
  lastCompletedDate?: LocalDate;
}

export interface DeriveOpportunitiesParams {
  patients: readonly Patient[];
  appointments: readonly Appointment[];
  plans: readonly TreatmentPlan[];
  todayLocalDate?: LocalDate;
  staleDraftDays?: number;
  recallMonthsThreshold?: number;
}

export interface OpportunitySummary {
  total: number;
  orcamento_aberto: number;
  consulta_sem_remarcacao: number;
  retorno_vencido: number;
  openBudgetTotalCents: Cents;
}

export interface OpportunityActionLink {
  label: "Abrir orçamento" | "Reagendar";
  to: string;
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  const first = trimmed.split(/\s+/)[0];
  return first || trimmed;
}

/** Calculate whole calendar days elapsed from `fromDate` to `toDate` without timezone drift. */
export function diffLocalDatesInDays(fromDate: LocalDate, toDate: LocalDate): number {
  const from = parseLocalDateParts(fromDate);
  const to = parseLocalDateParts(toDate);
  if (!from || !to) {
    return 0;
  }
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.floor((toUtc - fromUtc) / 86_400_000);
}

/**
 * 1. Orçamento em aberto (`orcamento_aberto`):
 * planos com `status === "rascunho"` criados há `>= staleDraftDays` (padrão 3 dias)
 * sem plano mais recente aprovado (aprovado / em_execucao / concluido) para o mesmo paciente.
 */
export function selectStaleDraftBudgetOpportunities(
  patients: readonly Patient[],
  plans: readonly TreatmentPlan[],
  todayLocalDate: LocalDate = getTodayLocalDate(),
  staleDraftDays = DEFAULT_STALE_DRAFT_DAYS,
): OpportunityItem[] {
  if (!isValidLocalDate(todayLocalDate)) {
    return [];
  }

  const minDays = Math.max(0, Math.floor(staleDraftDays));
  const activePatientsByKey = new Map<string, Patient>();
  for (const patient of patients) {
    if (patient.active) {
      activePatientsByKey.set(`${patient.clinic_id}:${patient.id}`, patient);
    }
  }

  // Track latest approved/active/completed plan timestamp per (clinic, patient)
  const latestApprovedMsByPatientKey = new Map<string, number>();
  for (const plan of plans) {
    if (plan.status === "rascunho") {
      continue;
    }
    const key = `${plan.clinic_id}:${plan.patient_id}`;
    const refIso = plan.approved_at ?? plan.created_at;
    const refMs = Date.parse(refIso);
    if (Number.isNaN(refMs)) {
      continue;
    }
    const prev = latestApprovedMsByPatientKey.get(key);
    if (prev === undefined || refMs > prev) {
      latestApprovedMsByPatientKey.set(key, refMs);
    }
  }

  const results: OpportunityItem[] = [];
  for (const plan of plans) {
    if (plan.status !== "rascunho") {
      continue;
    }

    const key = `${plan.clinic_id}:${plan.patient_id}`;
    const patient = activePatientsByKey.get(key);
    if (!patient) {
      continue;
    }

    const createdMs = Date.parse(plan.created_at);
    if (Number.isNaN(createdMs)) {
      continue;
    }

    const latestApprovedMs = latestApprovedMsByPatientKey.get(key);
    if (latestApprovedMs !== undefined && latestApprovedMs >= createdMs) {
      continue;
    }

    let createdLocalDate: LocalDate;
    try {
      createdLocalDate = isoToLocalDate(plan.created_at);
    } catch {
      continue;
    }

    const ageDays = diffLocalDatesInDays(createdLocalDate, todayLocalDate);
    if (ageDays < minDays) {
      continue;
    }

    const labelSuffix = plan.title?.trim() ? ` (${plan.title.trim()})` : "";
    results.push({
      id: `budget:${plan.id}`,
      type: "orcamento_aberto",
      clinicId: plan.clinic_id,
      patient,
      referenceDate: createdLocalDate,
      daysPending: ageDays,
      title: "Orçamento em aberto",
      summary: `Rascunho criado em ${formatLocalDateBR(createdLocalDate)}${labelSuffix}, aguardando aprovação.`,
      planId: plan.id,
      planTitle: plan.title,
      planTotalCents: plan.total_cents,
      dentistId: plan.dentist_id,
    });
  }

  return results;
}

/**
 * 2. Falta / Cancelamento sem remarcação (`consulta_sem_remarcacao`):
 * consultas com `status === "faltou"` ou `"cancelado"` sem novo agendamento ocupante posterior
 * para o mesmo paciente. Emite apenas a ocorrência mais recente pendente por paciente.
 */
export function selectUnrescheduledAppointmentOpportunities(
  patients: readonly Patient[],
  appointments: readonly Appointment[],
  todayLocalDate: LocalDate = getTodayLocalDate(),
): OpportunityItem[] {
  if (!isValidLocalDate(todayLocalDate)) {
    return [];
  }

  const activePatientsByKey = new Map<string, Patient>();
  for (const patient of patients) {
    if (patient.active) {
      activePatientsByKey.set(`${patient.clinic_id}:${patient.id}`, patient);
    }
  }

  const appointmentsByPatientKey = new Map<string, Appointment[]>();
  for (const appointment of appointments) {
    const key = `${appointment.clinic_id}:${appointment.patient_id}`;
    if (!activePatientsByKey.has(key)) {
      continue;
    }
    const list = appointmentsByPatientKey.get(key);
    if (list) {
      list.push(appointment);
    } else {
      appointmentsByPatientKey.set(key, [appointment]);
    }
  }

  const results: OpportunityItem[] = [];

  for (const [key, patientAppointments] of appointmentsByPatientKey.entries()) {
    const patient = activePatientsByKey.get(key);
    if (!patient) {
      continue;
    }

    const missedOrCancelled = patientAppointments
      .filter((appt) => MISSED_OR_CANCELLED_STATUSES.has(appt.status))
      .sort((a, b) => {
        const startDiff = Date.parse(b.starts_at) - Date.parse(a.starts_at);
        if (!Number.isNaN(startDiff) && startDiff !== 0) {
          return startDiff;
        }
        return b.updated_at.localeCompare(a.updated_at);
      });

    if (missedOrCancelled.length === 0) {
      continue;
    }

    const latestMissed = missedOrCancelled[0];
    const missedStartMs = Date.parse(latestMissed.starts_at);
    const missedUpdatedMs = Date.parse(latestMissed.updated_at);
    if (Number.isNaN(missedStartMs)) {
      continue;
    }

    const hasSubsequentOccupying = patientAppointments.some((other) => {
      if (other.id === latestMissed.id || !OCCUPYING_OR_COMPLETED_STATUSES.has(other.status)) {
        return false;
      }
      const otherStartMs = Date.parse(other.starts_at);
      if (Number.isNaN(otherStartMs)) {
        return false;
      }
      if (otherStartMs > missedStartMs) {
        return true;
      }
      // Handles rescheduling a cancelled future appointment to an earlier future slot
      try {
        const otherLocalDate = isoToLocalDate(other.starts_at);
        const otherCreatedMs = Date.parse(other.created_at);
        return (
          otherLocalDate >= todayLocalDate &&
          !Number.isNaN(otherCreatedMs) &&
          !Number.isNaN(missedUpdatedMs) &&
          otherCreatedMs >= missedUpdatedMs
        );
      } catch {
        return false;
      }
    });

    if (hasSubsequentOccupying) {
      continue;
    }

    let missedLocalDate: LocalDate;
    try {
      missedLocalDate = isoToLocalDate(latestMissed.starts_at);
    } catch {
      continue;
    }

    const statusLabel = latestMissed.status === "faltou" ? "Falta" : "Cancelamento";
    const daysPending = Math.max(0, diffLocalDatesInDays(missedLocalDate, todayLocalDate));

    results.push({
      id: `missed:${latestMissed.id}`,
      type: "consulta_sem_remarcacao",
      clinicId: latestMissed.clinic_id,
      patient,
      referenceDate: missedLocalDate,
      daysPending,
      title: `${statusLabel} sem remarcação`,
      summary: `${statusLabel} registrada em ${formatLocalDateBR(missedLocalDate)}, sem novo horário agendado.`,
      appointmentId: latestMissed.id,
      appointmentStatus: latestMissed.status as "faltou" | "cancelado",
      dentistId: latestMissed.dentist_id,
    });
  }

  return results;
}

/**
 * 3. Retorno periódico vencido (`retorno_vencido`):
 * reutiliza integralmente `selectPendingRecalls` como única fonte de verdade.
 */
export function selectOverdueRecallOpportunities(
  patients: readonly Patient[],
  appointments: readonly Appointment[],
  todayLocalDate: LocalDate = getTodayLocalDate(),
  recallMonthsThreshold = 6,
): OpportunityItem[] {
  const pendingRecalls = selectPendingRecalls(
    patients,
    appointments,
    todayLocalDate,
    recallMonthsThreshold,
  );

  return pendingRecalls.map((recall) => {
    const daysPending = Math.max(0, diffLocalDatesInDays(recall.referenceDate, todayLocalDate));
    let summary: string;
    if (recall.reason === "scheduled_recall" && recall.nextRecallDate) {
      summary = `Retorno programado para ${formatLocalDateBR(recall.nextRecallDate)} sem consulta agendada.`;
    } else if (recall.reason === "both" && recall.nextRecallDate && recall.lastCompletedDate) {
      summary = `Retorno previsto em ${formatLocalDateBR(recall.nextRecallDate)} e última consulta em ${formatLocalDateBR(recall.lastCompletedDate)}.`;
    } else if (recall.lastCompletedDate) {
      summary = `Última consulta concluída em ${formatLocalDateBR(recall.lastCompletedDate)}, sem retorno agendado.`;
    } else {
      summary = `Revisão periódica pendente desde ${formatLocalDateBR(recall.referenceDate)}.`;
    }

    return {
      id: `recall:${recall.patient.id}`,
      type: "retorno_vencido",
      clinicId: recall.patient.clinic_id,
      patient: recall.patient,
      referenceDate: recall.referenceDate,
      daysPending,
      title: "Retorno periódico vencido",
      summary,
      recallReason: recall.reason,
      nextRecallDate: recall.nextRecallDate,
      lastCompletedDate: recall.lastCompletedDate,
    };
  });
}

/** Derive all actionable CRM opportunities from existing domain sources with zero duplication. */
export function deriveOpportunities({
  patients,
  appointments,
  plans,
  todayLocalDate = getTodayLocalDate(),
  staleDraftDays = DEFAULT_STALE_DRAFT_DAYS,
  recallMonthsThreshold = 6,
}: DeriveOpportunitiesParams): OpportunityItem[] {
  if (!isValidLocalDate(todayLocalDate)) {
    return [];
  }

  const budgetOpportunities = selectStaleDraftBudgetOpportunities(
    patients,
    plans,
    todayLocalDate,
    staleDraftDays,
  );
  const appointmentOpportunities = selectUnrescheduledAppointmentOpportunities(
    patients,
    appointments,
    todayLocalDate,
  );
  const recallOpportunities = selectOverdueRecallOpportunities(
    patients,
    appointments,
    todayLocalDate,
    recallMonthsThreshold,
  );

  return [...budgetOpportunities, ...appointmentOpportunities, ...recallOpportunities].sort(
    (a, b) => {
      if (a.daysPending !== b.daysPending) {
        return b.daysPending - a.daysPending;
      }
      if (a.referenceDate !== b.referenceDate) {
        return a.referenceDate.localeCompare(b.referenceDate);
      }
      return a.patient.full_name.localeCompare(b.patient.full_name, "pt-BR");
    },
  );
}

/** Filter opportunities by category type and free-text query (patient, guardian, phone, summary). */
export function filterOpportunities(
  opportunities: readonly OpportunityItem[],
  filters: { type?: OpportunityType | "all"; search?: string },
): OpportunityItem[] {
  const typeFilter = filters.type && filters.type !== "all" ? filters.type : undefined;
  const search = filters.search?.trim().toLowerCase() ?? "";
  const digitsSearch = search.replace(/\D/g, "");

  return opportunities.filter((item) => {
    if (typeFilter && item.type !== typeFilter) {
      return false;
    }
    if (!search) {
      return true;
    }

    const nameMatch = item.patient.full_name.toLowerCase().includes(search);
    const guardianMatch = item.patient.guardian?.full_name.toLowerCase().includes(search) ?? false;
    const summaryMatch =
      item.title.toLowerCase().includes(search) || item.summary.toLowerCase().includes(search);
    const phoneMatch =
      digitsSearch.length > 0 &&
      (item.patient.phone_e164.includes(digitsSearch) ||
        (item.patient.guardian?.phone_e164.includes(digitsSearch) ?? false));

    return nameMatch || guardianMatch || summaryMatch || phoneMatch;
  });
}

/** Compute KPI counts and open-budget total value across opportunities. */
export function summarizeOpportunities(
  opportunities: readonly OpportunityItem[],
): OpportunitySummary {
  let openBudgets = 0;
  let missedAppointments = 0;
  let overdueRecalls = 0;
  let openBudgetTotal = 0;

  for (const item of opportunities) {
    if (item.type === "orcamento_aberto") {
      openBudgets += 1;
      openBudgetTotal += item.planTotalCents ?? 0;
    } else if (item.type === "consulta_sem_remarcacao") {
      missedAppointments += 1;
    } else {
      overdueRecalls += 1;
    }
  }

  return {
    total: opportunities.length,
    orcamento_aberto: openBudgets,
    consulta_sem_remarcacao: missedAppointments,
    retorno_vencido: overdueRecalls,
    openBudgetTotalCents: toCents(openBudgetTotal),
  };
}

/**
 * Build a strictly non-clinical pt-BR WhatsApp follow-up message for an opportunity.
 * Uses guardian greeting when the patient has a legal guardian phone configured.
 * Never includes diagnoses, procedures, teeth, clinical notes, or values.
 */
export function buildOpportunityWhatsAppMessage(
  opportunity: Pick<OpportunityItem, "type">,
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
  clinicName: string,
): string {
  const safeClinic = clinicName.trim() || "nossa clínica";
  const firstName = getFirstName(patient.full_name);
  const usesGuardian = Boolean(patient.guardian?.phone_e164);
  const guardianName = patient.guardian?.full_name.trim() || "Responsável";

  if (opportunity.type === "retorno_vencido") {
    return buildRecallWhatsAppMessage(patient, safeClinic);
  }

  if (opportunity.type === "orcamento_aberto") {
    if (usesGuardian) {
      return `Olá, ${guardianName}! Aqui é da ${safeClinic}. Passando para saber se ficou alguma dúvida sobre a proposta de atendimento de ${firstName}. Podemos ajudar a agendar um horário?`;
    }
    return `Olá, ${firstName}! Aqui é da ${safeClinic}. Passando para saber se ficou alguma dúvida sobre a proposta de atendimento que conversamos. Podemos ajudar a agendar um horário?`;
  }

  if (usesGuardian) {
    return `Olá, ${guardianName}! Aqui é da ${safeClinic}. Notamos que o último horário de ${firstName} não pôde acontecer e queremos ajudar a encontrar um novo dia que fique melhor para vocês. Vamos remarcar?`;
  }
  return `Olá, ${firstName}! Aqui é da ${safeClinic}. Notamos que seu último horário não pôde acontecer e queremos ajudar a encontrar um novo dia que fique melhor para você. Vamos remarcar?`;
}

/**
 * Build manual `https://wa.me/<digits>?text=<encoded>` link targeting guardian for minors
 * (`getOperationalPhone`) and strictly omitting any clinical information.
 */
export function buildOpportunityWhatsAppUrl(
  opportunity: Pick<OpportunityItem, "type">,
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
  clinicName: string,
): string {
  const rawPhone = getOperationalPhone(patient);
  const normalizedPhone = normalizePhoneToE164(rawPhone) ?? rawPhone;
  const digits = normalizedPhone.replace(/\D/g, "");
  if (!digits) {
    throw new Error("Telefone operacional inválido para WhatsApp.");
  }
  const message = buildOpportunityWhatsAppMessage(opportunity, patient, clinicName);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Build the primary contextual navigation action for each opportunity category. */
export function getOpportunityActionLink(opportunity: OpportunityItem): OpportunityActionLink {
  if (opportunity.type === "orcamento_aberto" && opportunity.planId) {
    return {
      label: "Abrir orçamento",
      to: `/pacientes/${opportunity.patient.id}/planos/${opportunity.planId}`,
    };
  }

  if (opportunity.type === "consulta_sem_remarcacao") {
    return {
      label: "Reagendar",
      to: buildSchedulePrefillUrl({
        patientId: opportunity.patient.id,
        dentistId: opportunity.dentistId,
        reason: "Remarcação de consulta",
      }),
    };
  }

  return {
    label: "Reagendar",
    to: buildSchedulePrefillUrl({
      patientId: opportunity.patient.id,
      reason: "Retorno periódico",
    }),
  };
}
