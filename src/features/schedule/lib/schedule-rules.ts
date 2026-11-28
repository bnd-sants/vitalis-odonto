import type {
  Appointment,
  AppointmentStatus,
  Chair,
  ID,
  ISODateTime,
  LocalDate,
  ScheduleBlock,
  ScheduleBlockRecurrence,
  ScheduleBlockTone,
  User,
} from "@/shared/types/domain";
import { isValidLocalDate, parseLocalDateParts } from "@/shared/lib/date";
import {
  DURATION_STEP_MIN,
  GRID_END_HOUR,
  GRID_START_HOUR,
  addDaysToLocalDate,
  addMinutesToUtcIso,
  formatIsoTimeBR,
  localDateTimeToUtcIso,
  utcIsoToLocalParts,
} from "@/features/schedule/lib/schedule-time";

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

export type ChairTurnoverLookup = ReadonlyMap<ID, number> | Partial<Record<ID, number>>;

export interface ExpandedScheduleBlock {
  occurrenceKey: string;
  blockId: ID;
  block: ScheduleBlock;
  clinic_id: ID;
  dentist_id?: ID;
  chair_id?: ID;
  title: string;
  notes?: string;
  color_tone: ScheduleBlockTone;
  recurrence: ScheduleBlockRecurrence;
  date: LocalDate;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
}

export interface ScheduleConflictCandidate {
  clinic_id: ID;
  dentist_id: ID;
  chair_id: ID;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  excludeAppointmentId?: ID;
}

export interface FindScheduleConflictOptions {
  /** Buffer de higienização por cadeira em minutos (`chair_id -> turnover_minutes`). */
  chairTurnoverById?: ChairTurnoverLookup;
  /** Bloqueios de horário (apenas os ativos `active === true` geram conflito). */
  blocks?: readonly ScheduleBlock[];
}

export interface ScheduleConflictResult {
  hasConflict: boolean;
  conflictType: "none" | "dentist" | "chair" | "both" | "block";
  dentistConflicts: Appointment[];
  chairConflicts: Appointment[];
  blockConflicts: ExpandedScheduleBlock[];
  message?: string;
}

export interface AvailableSlotSuggestion {
  date: LocalDate;
  startTime: string;
  endTime: string;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  dentistId: ID;
  chairId: ID;
}

export interface FindNextAvailableSlotsParams {
  clinicId: ID;
  fromDate: LocalDate;
  /** Limite mínimo de início em ISO UTC (ex.: instante atual para evitar horários passados no dia). */
  minStartAt?: ISODateTime;
  durationMin: number;
  dentists: readonly Pick<User, "id" | "clinic_id" | "active" | "roles" | "cro">[];
  chairs: readonly Pick<Chair, "id" | "clinic_id" | "active" | "turnover_minutes">[];
  appointments: readonly Appointment[];
  blocks?: readonly ScheduleBlock[];
  dentistId?: ID;
  chairId?: ID;
  maxResults?: number;
  searchDays?: number;
  workdayStartHour?: number;
  workdayEndHour?: number;
  slotStepMin?: number;
}

function getChairTurnoverMinutes(lookup: ChairTurnoverLookup | undefined, chairId: ID): number {
  if (!lookup) {
    return 0;
  }
  const value =
    lookup instanceof Map ? lookup.get(chairId) : (lookup as Partial<Record<ID, number>>)[chairId];
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.trunc(value);
}

function getLocalDateWeekday(date: LocalDate): number {
  const parts = parseLocalDateParts(date);
  if (!parts) {
    return -1;
  }
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

function formatMinutesAsHHmm(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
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

/**
 * Expand active `ScheduleBlock` definitions (none / daily / weekly) into concrete occurrences
 * covering the inclusive local-date window `[fromDate, toDate]`.
 */
export function expandScheduleBlocksForRange(
  blocks: readonly ScheduleBlock[],
  fromDate: LocalDate,
  toDate: LocalDate,
): ExpandedScheduleBlock[] {
  if (!isValidLocalDate(fromDate) || !isValidLocalDate(toDate) || fromDate > toDate) {
    return [];
  }

  const expanded: ExpandedScheduleBlock[] = [];

  for (const block of blocks) {
    if (!block.active) continue;

    const startMs = Date.parse(block.starts_at);
    const endMs = Date.parse(block.ends_at);
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) continue;

    const durationMs = endMs - startMs;
    const startLocal = utcIsoToLocalParts(block.starts_at);
    const baseDate = startLocal.date;

    if (baseDate > toDate) continue;

    const pushOccurrence = (date: LocalDate, startsAt: ISODateTime, endsAt: ISODateTime) => {
      expanded.push({
        occurrenceKey: `${block.id}:${date}`,
        blockId: block.id,
        block,
        clinic_id: block.clinic_id,
        dentist_id: block.dentist_id,
        chair_id: block.chair_id,
        title: block.title,
        notes: block.notes,
        color_tone: block.color_tone,
        recurrence: block.recurrence,
        date,
        starts_at: startsAt,
        ends_at: endsAt,
      });
    };

    if (block.recurrence === "none") {
      const endDate = utcIsoToLocalParts(block.ends_at).date;
      if (endDate >= fromDate && baseDate <= toDate) {
        pushOccurrence(baseDate, block.starts_at, block.ends_at);
      }
      continue;
    }

    const untilDate =
      block.recurrence_until && isValidLocalDate(block.recurrence_until)
        ? block.recurrence_until
        : undefined;
    const effectiveEnd = untilDate && untilDate < toDate ? untilDate : toDate;
    if (effectiveEnd < fromDate || effectiveEnd < baseDate) {
      continue;
    }

    const effectiveStart = fromDate > baseDate ? fromDate : baseDate;

    if (block.recurrence === "daily") {
      let cursor = effectiveStart;
      while (cursor <= effectiveEnd) {
        const occStart =
          cursor === baseDate ? block.starts_at : localDateTimeToUtcIso(cursor, startLocal.time);
        const occEnd = new Date(Date.parse(occStart) + durationMs).toISOString();
        pushOccurrence(cursor, occStart, occEnd);
        cursor = addDaysToLocalDate(cursor, 1);
      }
      continue;
    }

    if (block.recurrence === "weekly") {
      const baseWeekday = getLocalDateWeekday(baseDate);
      const startWeekday = getLocalDateWeekday(effectiveStart);
      if (baseWeekday < 0 || startWeekday < 0) continue;

      const offsetDays = (baseWeekday - startWeekday + 7) % 7;
      let cursor = addDaysToLocalDate(effectiveStart, offsetDays);
      while (cursor <= effectiveEnd) {
        const occStart =
          cursor === baseDate ? block.starts_at : localDateTimeToUtcIso(cursor, startLocal.time);
        const occEnd = new Date(Date.parse(occStart) + durationMs).toISOString();
        pushOccurrence(cursor, occStart, occEnd);
        cursor = addDaysToLocalDate(cursor, 7);
      }
    }
  }

  return expanded.sort((a, b) => {
    const diff = Date.parse(a.starts_at) - Date.parse(b.starts_at);
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title, "pt-BR");
  });
}

function blockAppliesToCandidate(
  occ: Pick<ExpandedScheduleBlock, "clinic_id" | "dentist_id" | "chair_id">,
  candidate: Pick<ScheduleConflictCandidate, "clinic_id" | "dentist_id" | "chair_id">,
): boolean {
  if (occ.clinic_id !== candidate.clinic_id) {
    return false;
  }
  const hasDentistScope = Boolean(occ.dentist_id);
  const hasChairScope = Boolean(occ.chair_id);

  // Bloqueio de clínica inteira quando ambos ausentes
  if (!hasDentistScope && !hasChairScope) {
    return true;
  }
  if (hasDentistScope && !hasChairScope) {
    return occ.dentist_id === candidate.dentist_id;
  }
  if (!hasDentistScope && hasChairScope) {
    return occ.chair_id === candidate.chair_id;
  }
  return occ.dentist_id === candidate.dentist_id || occ.chair_id === candidate.chair_id;
}

/**
 * Detect dentist, chair (including optional per-chair turnover/sterilization buffer),
 * and active schedule-block conflicts in the same clinic (AG-03).
 */
export function findScheduleConflict(
  candidate: ScheduleConflictCandidate,
  existing: readonly Appointment[],
  options?: FindScheduleConflictOptions,
): ScheduleConflictResult {
  const dentistConflicts: Appointment[] = [];
  const chairConflicts: Appointment[] = [];
  const blockConflicts: ExpandedScheduleBlock[] = [];

  const candidateTurnoverMin = getChairTurnoverMinutes(
    options?.chairTurnoverById,
    candidate.chair_id,
  );
  const candidateChairEnd =
    candidateTurnoverMin > 0
      ? addMinutesToUtcIso(candidate.ends_at, candidateTurnoverMin)
      : candidate.ends_at;

  let hasDirectChairOverlap = false;
  let turnoverConflictMinutes = candidateTurnoverMin;

  for (const item of existing) {
    if (item.clinic_id !== candidate.clinic_id) continue;
    if (candidate.excludeAppointmentId && item.id === candidate.excludeAppointmentId) continue;
    if (!isOccupyingStatus(item.status)) continue;

    // Dentista ocupa exatamente [starts_at, ends_at)
    if (
      item.dentist_id === candidate.dentist_id &&
      intervalsOverlap(candidate.starts_at, candidate.ends_at, item.starts_at, item.ends_at)
    ) {
      dentistConflicts.push(item);
    }

    // Cadeira ocupa [starts_at, ends_at + turnover_minutes)
    if (item.chair_id === candidate.chair_id) {
      const itemTurnoverMin = getChairTurnoverMinutes(options?.chairTurnoverById, item.chair_id);
      const itemChairEnd =
        itemTurnoverMin > 0 ? addMinutesToUtcIso(item.ends_at, itemTurnoverMin) : item.ends_at;

      if (intervalsOverlap(candidate.starts_at, candidateChairEnd, item.starts_at, itemChairEnd)) {
        chairConflicts.push(item);
        if (
          intervalsOverlap(candidate.starts_at, candidate.ends_at, item.starts_at, item.ends_at)
        ) {
          hasDirectChairOverlap = true;
        } else {
          turnoverConflictMinutes = Math.max(turnoverConflictMinutes, itemTurnoverMin);
        }
      }
    }
  }

  if (options?.blocks && options.blocks.length > 0) {
    const startMs = Date.parse(candidate.starts_at);
    const endMs = Date.parse(candidate.ends_at);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      const startDate = utcIsoToLocalParts(candidate.starts_at).date;
      const endDate = utcIsoToLocalParts(candidate.ends_at).date;
      const expanded = expandScheduleBlocksForRange(
        options.blocks,
        addDaysToLocalDate(startDate, -1),
        endDate,
      );
      for (const occ of expanded) {
        if (!blockAppliesToCandidate(occ, candidate)) continue;
        if (intervalsOverlap(candidate.starts_at, candidate.ends_at, occ.starts_at, occ.ends_at)) {
          blockConflicts.push(occ);
        }
      }
    }
  }

  const hasDentist = dentistConflicts.length > 0;
  const hasChair = chairConflicts.length > 0;
  const hasBlock = blockConflicts.length > 0;

  if (!hasDentist && !hasChair && !hasBlock) {
    return {
      hasConflict: false,
      conflictType: "none",
      dentistConflicts,
      chairConflicts,
      blockConflicts,
    };
  }

  if (hasDentist && hasChair) {
    return {
      hasConflict: true,
      conflictType: "both",
      dentistConflicts,
      chairConflicts,
      blockConflicts,
      message: "Conflito de horário: dentista e cadeira já possuem agendamento neste intervalo.",
    };
  }

  if (hasDentist) {
    return {
      hasConflict: true,
      conflictType: "dentist",
      dentistConflicts,
      chairConflicts,
      blockConflicts,
      message: "Conflito de horário: o dentista selecionado já possui agendamento neste intervalo.",
    };
  }

  if (hasChair) {
    return {
      hasConflict: true,
      conflictType: "chair",
      dentistConflicts,
      chairConflicts,
      blockConflicts,
      message: hasDirectChairOverlap
        ? "Conflito de horário: a cadeira selecionada já está ocupada neste intervalo."
        : `Conflito de horário: a cadeira selecionada está reservada para higienização (${turnoverConflictMinutes} min) neste intervalo.`,
    };
  }

  const firstBlock = blockConflicts[0];
  return {
    hasConflict: true,
    conflictType: "block",
    dentistConflicts,
    chairConflicts,
    blockConflicts,
    message: `Horário bloqueado: "${firstBlock.title}" (${formatIsoTimeBR(firstBlock.starts_at)}–${formatIsoTimeBR(firstBlock.ends_at)}).`,
  };
}

/**
 * Find up to `maxResults` (default 5) next free appointment slots respecting
 * occupying appointments, active schedule blocks, and chair turnover buffers.
 */
export function findNextAvailableSlots(
  params: FindNextAvailableSlotsParams,
): AvailableSlotSuggestion[] {
  const {
    clinicId,
    fromDate,
    minStartAt,
    durationMin,
    dentists,
    chairs,
    appointments,
    blocks = [],
    dentistId,
    chairId,
    maxResults = 5,
    searchDays = 14,
    workdayStartHour = GRID_START_HOUR,
    workdayEndHour = GRID_END_HOUR,
    slotStepMin = DURATION_STEP_MIN,
  } = params;

  if (
    !isValidLocalDate(fromDate) ||
    !Number.isFinite(durationMin) ||
    durationMin < DURATION_STEP_MIN ||
    maxResults <= 0 ||
    searchDays <= 0 ||
    slotStepMin <= 0
  ) {
    return [];
  }

  const eligibleDentists = dentists.filter(
    (d) =>
      d.clinic_id === clinicId &&
      d.active &&
      d.roles.includes("dentista") &&
      Boolean(d.cro?.trim()) &&
      (!dentistId || d.id === dentistId),
  );
  const eligibleChairs = chairs.filter(
    (c) => c.clinic_id === clinicId && c.active && (!chairId || c.id === chairId),
  );

  if (eligibleDentists.length === 0 || eligibleChairs.length === 0) {
    return [];
  }

  const chairTurnoverById = new Map<ID, number>(
    chairs.filter((c) => c.clinic_id === clinicId).map((c) => [c.id, c.turnover_minutes ?? 0]),
  );

  const clinicOccupyingAppointments = appointments.filter(
    (a) => a.clinic_id === clinicId && isOccupyingStatus(a.status),
  );

  const lastDate = addDaysToLocalDate(fromDate, searchDays - 1);
  const expandedBlocks = expandScheduleBlocksForRange(blocks, fromDate, lastDate).filter(
    (occ) => occ.clinic_id === clinicId,
  );

  const minStartMs = minStartAt ? Date.parse(minStartAt) : Number.NEGATIVE_INFINITY;
  const workdayStartMin = workdayStartHour * 60;
  const workdayEndMin = workdayEndHour * 60;

  const suggestions: AvailableSlotSuggestion[] = [];

  for (
    let dayOffset = 0;
    dayOffset < searchDays && suggestions.length < maxResults;
    dayOffset += 1
  ) {
    const currentDate = addDaysToLocalDate(fromDate, dayOffset);
    const dayBlocks = expandedBlocks.filter((occ) => occ.date === currentDate);

    for (
      let startMin = workdayStartMin;
      startMin + durationMin <= workdayEndMin && suggestions.length < maxResults;
      startMin += slotStepMin
    ) {
      const startTime = formatMinutesAsHHmm(startMin);
      const endTime = formatMinutesAsHHmm(startMin + durationMin);
      const startsAt = localDateTimeToUtcIso(currentDate, startTime);
      const startsAtMs = Date.parse(startsAt);

      if (Number.isFinite(minStartMs) && startsAtMs < minStartMs) {
        continue;
      }

      const endsAt = addMinutesToUtcIso(startsAt, durationMin);

      let matchedPair: { dentistId: ID; chairId: ID } | null = null;

      for (const dentist of eligibleDentists) {
        for (const chair of eligibleChairs) {
          const candidate: ScheduleConflictCandidate = {
            clinic_id: clinicId,
            dentist_id: dentist.id,
            chair_id: chair.id,
            starts_at: startsAt,
            ends_at: endsAt,
          };

          const hasBlockOverlap = dayBlocks.some(
            (occ) =>
              blockAppliesToCandidate(occ, candidate) &&
              intervalsOverlap(startsAt, endsAt, occ.starts_at, occ.ends_at),
          );
          if (hasBlockOverlap) {
            continue;
          }

          const conflict = findScheduleConflict(candidate, clinicOccupyingAppointments, {
            chairTurnoverById,
          });
          if (!conflict.hasConflict) {
            matchedPair = { dentistId: dentist.id, chairId: chair.id };
            break;
          }
        }
        if (matchedPair) break;
      }

      if (matchedPair) {
        suggestions.push({
          date: currentDate,
          startTime,
          endTime,
          starts_at: startsAt,
          ends_at: endsAt,
          dentistId: matchedPair.dentistId,
          chairId: matchedPair.chairId,
        });
      }
    }
  }

  return suggestions;
}

/** Migrate legacy appointment statuses per `02-refatoracao.md`. */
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
