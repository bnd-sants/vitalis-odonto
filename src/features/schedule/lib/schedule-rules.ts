import type { Appointment, AppointmentStatus, ID, ISODateTime } from "@/shared/types/domain";

export const OCCUPYING_STATUSES: readonly AppointmentStatus[] = [
  "agendado",
  "confirmado",
  "em_atendimento",
];

export const ALLOWED_STATUS_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  agendado: ["confirmado", "faltou", "cancelado"],
  confirmado: ["em_atendimento", "faltou", "cancelado"],
  em_atendimento: ["concluido"],
  concluido: [],
  faltou: [],
  cancelado: [],
};

export type LegacyAppointmentStatus =
  "pendente" | "confirmado" | "check-in" | "em-atendimento" | "concluido" | "cancelado" | "falta";

export interface ScheduleConflictCandidate {
  clinic_id: ID;
  dentist_id: ID;
  chair_id: ID;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  excludeAppointmentId?: ID;
}

export interface ScheduleConflictResult {
  hasConflict: boolean;
  conflictType: "none" | "dentist" | "chair" | "both";
  dentistConflicts: Appointment[];
  chairConflicts: Appointment[];
  message?: string;
}

/** Return true if status occupies dentist & chair capacity (AG-04). */
export function isOccupyingStatus(status: AppointmentStatus): boolean {
  return OCCUPYING_STATUSES.includes(status);
}

/** Validate allowed appointment status transitions (AG-05). */
export function canTransitionAppointmentStatus(
  from: AppointmentStatus,
  to: AppointmentStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

/** Only active pre-attendance appointments can be rescheduled. */
export function canRescheduleAppointment(status: AppointmentStatus): boolean {
  return status === "agendado" || status === "confirmado";
}

/** Patient arrival (`arrived_at`) can be logged for `agendado` or `confirmado` without extra status (AG-05). */
export function canRecordArrival(appointment: Pick<Appointment, "status" | "arrived_at">): boolean {
  return (
    (appointment.status === "agendado" || appointment.status === "confirmado") &&
    !appointment.arrived_at
  );
}

/** Half-open interval overlap check `[aStart, aEnd) ∩ [bStart, bEnd) ≠ ∅`. */
export function intervalsOverlap(
  aStart: ISODateTime,
  aEnd: ISODateTime,
  bStart: ISODateTime,
  bEnd: ISODateTime,
): boolean {
  const aStartMs = new Date(aStart).getTime();
  const aEndMs = new Date(aEnd).getTime();
  const bStartMs = new Date(bStart).getTime();
  const bEndMs = new Date(bEnd).getTime();

  if (
    Number.isNaN(aStartMs) ||
    Number.isNaN(aEndMs) ||
    Number.isNaN(bStartMs) ||
    Number.isNaN(bEndMs)
  ) {
    return false;
  }

  return aStartMs < bEndMs && bStartMs < aEndMs;
}

/** Detect dentist and/or chair overlap against occupying appointments of the same clinic (AG-03). */
export function findScheduleConflict(
  candidate: ScheduleConflictCandidate,
  existing: readonly Appointment[],
): ScheduleConflictResult {
  const dentistConflicts: Appointment[] = [];
  const chairConflicts: Appointment[] = [];

  for (const item of existing) {
    if (item.clinic_id !== candidate.clinic_id) continue;
    if (candidate.excludeAppointmentId && item.id === candidate.excludeAppointmentId) continue;
    if (!isOccupyingStatus(item.status)) continue;
    if (!intervalsOverlap(candidate.starts_at, candidate.ends_at, item.starts_at, item.ends_at)) {
      continue;
    }

    if (item.dentist_id === candidate.dentist_id) {
      dentistConflicts.push(item);
    }
    if (item.chair_id === candidate.chair_id) {
      chairConflicts.push(item);
    }
  }

  const hasDentist = dentistConflicts.length > 0;
  const hasChair = chairConflicts.length > 0;

  if (!hasDentist && !hasChair) {
    return {
      hasConflict: false,
      conflictType: "none",
      dentistConflicts,
      chairConflicts,
    };
  }

  if (hasDentist && hasChair) {
    return {
      hasConflict: true,
      conflictType: "both",
      dentistConflicts,
      chairConflicts,
      message: "Conflito de horário: dentista e cadeira já possuem agendamento neste intervalo.",
    };
  }

  if (hasDentist) {
    return {
      hasConflict: true,
      conflictType: "dentist",
      dentistConflicts,
      chairConflicts,
      message: "Conflito de horário: o dentista selecionado já possui agendamento neste intervalo.",
    };
  }

  return {
    hasConflict: true,
    conflictType: "chair",
    dentistConflicts,
    chairConflicts,
    message: "Conflito de horário: a cadeira selecionada já está ocupada neste intervalo.",
  };
}

/** Migrate legacy Vitalis Vet appointment statuses per `02-refatoracao.md`. */
export function migrateLegacyAppointmentStatus(
  legacy: LegacyAppointmentStatus,
  arrivedAtFallback?: ISODateTime,
): { status: AppointmentStatus; arrived_at?: ISODateTime } {
  switch (legacy) {
    case "pendente":
      return { status: "agendado" };
    case "confirmado":
      return { status: "confirmado" };
    case "check-in":
      return {
        status: "confirmado",
        arrived_at: arrivedAtFallback ?? new Date().toISOString(),
      };
    case "em-atendimento":
      return { status: "em_atendimento" };
    case "concluido":
      return { status: "concluido" };
    case "falta":
      return { status: "faltou" };
    case "cancelado":
      return { status: "cancelado" };
  }
}
