import { useMemo } from "react";
import { CalendarOff, Plus, Repeat, Sparkles, UserCheck, X } from "lucide-react";
import type {
  Appointment,
  Chair,
  ID,
  LocalDate,
  Patient,
  ScheduleBlock,
  ScheduleBlockTone,
  User,
} from "@/shared/types/domain";
import { cn } from "@/lib/utils";
import { StatusPill } from "@/shared/components/StatusPill";
import {
  expandScheduleBlocksForRange,
  isOccupyingStatus,
  type ExpandedScheduleBlock,
} from "@/features/schedule/lib/schedule-rules";
import {
  GRID_SLOTS,
  GRID_START_HOUR,
  SLOT_STEP_MIN,
  addMinutesToUtcIso,
  formatIsoTimeBR,
  formatLocalDateShortWeekdayBR,
  getDurationMinutes,
  getWeekDates,
  localDateTimeToUtcIso,
  utcIsoToLocalParts,
} from "@/features/schedule/lib/schedule-time";

export type ScheduleViewMode = "day" | "week";
export type ScheduleGroupBy = "dentist" | "chair";

interface ScheduleGridProps {
  viewMode: ScheduleViewMode;
  groupBy: ScheduleGroupBy;
  selectedDate: LocalDate;
  todayDate: LocalDate;
  appointments: Appointment[];
  blocks?: readonly ScheduleBlock[];
  dentists: User[];
  chairs: Chair[];
  patientsById: ReadonlyMap<ID, Patient>;
  dentistsById: ReadonlyMap<ID, User>;
  chairsById: ReadonlyMap<ID, Chair>;
  dentistFilter?: string;
  chairFilter?: string;
  dimPastSlots?: boolean;
  now?: Date;
  canDeactivateBlock?: (block: ScheduleBlock) => boolean;
  onDeactivateBlock?: (block: ScheduleBlock) => void;
  onSelectAppointment: (appointment: Appointment) => void;
  onCreateAtSlot: (prefill: {
    date: LocalDate;
    startTime?: string;
    dentistId?: string;
    chairId?: string;
  }) => void;
}

const SLOT_HEIGHT_PX = 64;
const MIN_CARD_HEIGHT_PX = 32;
const TIMELINE_START_MIN = GRID_START_HOUR * 60;
const TIMELINE_TOTAL_HEIGHT = GRID_SLOTS.length * SLOT_HEIGHT_PX;

const HATCHED_BG_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, transparent, transparent 6px, rgba(71, 85, 105, 0.11) 6px, rgba(71, 85, 105, 0.11) 12px)",
} as const;

const TURNOVER_HATCHED_BG_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(14, 165, 233, 0.12) 4px, rgba(14, 165, 233, 0.12) 8px)",
} as const;

interface PositionedAppointment {
  appointment: Appointment;
  topPx: number;
  heightPx: number;
  laneIndex: number;
  laneCount: number;
}

interface PositionedBlock {
  occurrence: ExpandedScheduleBlock;
  topPx: number;
  heightPx: number;
}

function layoutColumnAppointments(items: Appointment[]): PositionedAppointment[] {
  const sorted = items
    .slice()
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  const placed: Array<{
    appointment: Appointment;
    startMs: number;
    endMs: number;
    topPx: number;
    heightPx: number;
    laneIndex: number;
  }> = [];
  const laneEnds: number[] = [];

  for (const appt of sorted) {
    const startLocal = utcIsoToLocalParts(appt.starts_at);
    const durationMin = Math.max(15, getDurationMinutes(appt.starts_at, appt.ends_at));
    const offsetMin = Math.max(0, startLocal.minutesFromMidnight - TIMELINE_START_MIN);
    const topPx = Math.min(
      TIMELINE_TOTAL_HEIGHT - MIN_CARD_HEIGHT_PX,
      Math.round((offsetMin / SLOT_STEP_MIN) * SLOT_HEIGHT_PX),
    );
    const heightPx = Math.max(
      MIN_CARD_HEIGHT_PX,
      Math.min(
        TIMELINE_TOTAL_HEIGHT - topPx - 4,
        Math.round((durationMin / SLOT_STEP_MIN) * SLOT_HEIGHT_PX) - 4,
      ),
    );

    const startMs = new Date(appt.starts_at).getTime();
    const endMs = new Date(appt.ends_at).getTime();

    let laneIndex = laneEnds.findIndex((laneEndMs) => laneEndMs <= startMs);
    if (laneIndex === -1) {
      laneIndex = laneEnds.length;
      laneEnds.push(endMs);
    } else {
      laneEnds[laneIndex] = endMs;
    }

    placed.push({ appointment: appt, startMs, endMs, topPx, heightPx, laneIndex });
  }

  return placed.map((entry) => {
    const overlapping = placed.filter(
      (other) => entry.startMs < other.endMs && other.startMs < entry.endMs,
    );
    const maxLane = Math.max(...overlapping.map((o) => o.laneIndex), 0);
    return {
      appointment: entry.appointment,
      topPx: entry.topPx,
      heightPx: entry.heightPx,
      laneIndex: entry.laneIndex,
      laneCount: maxLane + 1,
    };
  });
}

function layoutColumnBlocks(occurrences: ExpandedScheduleBlock[]): PositionedBlock[] {
  return occurrences.map((occurrence) => {
    const startLocal = utcIsoToLocalParts(occurrence.starts_at);
    const durationMin = Math.max(15, getDurationMinutes(occurrence.starts_at, occurrence.ends_at));
    const offsetMin = Math.max(0, startLocal.minutesFromMidnight - TIMELINE_START_MIN);
    const topPx = Math.min(
      TIMELINE_TOTAL_HEIGHT - MIN_CARD_HEIGHT_PX,
      Math.round((offsetMin / SLOT_STEP_MIN) * SLOT_HEIGHT_PX),
    );
    const heightPx = Math.max(
      MIN_CARD_HEIGHT_PX,
      Math.min(
        TIMELINE_TOTAL_HEIGHT - topPx - 4,
        Math.round((durationMin / SLOT_STEP_MIN) * SLOT_HEIGHT_PX) - 4,
      ),
    );
    return { occurrence, topPx, heightPx };
  });
}

function getCardToneClass(status: Appointment["status"]): string {
  switch (status) {
    case "confirmado":
      return "border-success/40 bg-success-50/80 hover:border-success";
    case "em_atendimento":
      return "border-primary bg-primary-50 hover:border-primary-700";
    case "concluido":
      return "border-success/30 bg-surface hover:border-success/60";
    case "faltou":
      return "border-warning/40 bg-warning-50/70 hover:border-warning";
    case "cancelado":
      return "border-border bg-muted/60 opacity-75 hover:opacity-100";
    default:
      return "border-primary-100 bg-primary-50/50 hover:border-primary";
  }
}

function getBlockToneClass(tone: ScheduleBlockTone): string {
  switch (tone) {
    case "amber":
      return "border-amber-300 bg-amber-50/80 text-amber-950";
    case "blue":
      return "border-blue-300 bg-blue-50/80 text-blue-950";
    case "rose":
      return "border-rose-300 bg-rose-50/80 text-rose-950";
    case "emerald":
      return "border-emerald-300 bg-emerald-50/80 text-emerald-950";
    default:
      return "border-slate-300 bg-slate-100/80 text-slate-900";
  }
}

function getBlockScopeLabel(
  occ: ExpandedScheduleBlock,
  dentistsById: ReadonlyMap<ID, User>,
  chairsById: ReadonlyMap<ID, Chair>,
): string {
  if (!occ.dentist_id && !occ.chair_id) {
    return "Clínica inteira";
  }
  const parts: string[] = [];
  if (occ.dentist_id) {
    parts.push(dentistsById.get(occ.dentist_id)?.full_name ?? "Dentista");
  }
  if (occ.chair_id) {
    parts.push(chairsById.get(occ.chair_id)?.name ?? "Cadeira");
  }
  return parts.join(" · ");
}

export function ScheduleGrid({
  viewMode,
  groupBy,
  selectedDate,
  todayDate,
  appointments,
  blocks = [],
  dentists,
  chairs,
  patientsById,
  dentistsById,
  chairsById,
  dentistFilter = "all",
  chairFilter = "all",
  dimPastSlots = false,
  now,
  canDeactivateBlock,
  onDeactivateBlock,
  onSelectAppointment,
  onCreateAtSlot,
}: ScheduleGridProps) {
  const nowMs = (now ?? new Date()).getTime();
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const rangeFrom = viewMode === "day" ? selectedDate : weekDates[0];
  const rangeTo = viewMode === "day" ? selectedDate : weekDates[6];

  const expandedBlocks = useMemo(() => {
    const raw = expandScheduleBlocksForRange(blocks, rangeFrom, rangeTo);
    return raw.filter((occ) => {
      if (dentistFilter !== "all" && occ.dentist_id && occ.dentist_id !== dentistFilter) {
        return false;
      }
      if (chairFilter !== "all" && occ.chair_id && occ.chair_id !== chairFilter) {
        return false;
      }
      return true;
    });
  }, [blocks, rangeFrom, rangeTo, dentistFilter, chairFilter]);

  const columns = useMemo(() => {
    if (groupBy === "dentist") {
      return dentists.map((d) => ({
        id: d.id,
        title: d.full_name,
        subtitle: d.cro ?? "Dentista",
      }));
    }
    return chairs.map((c) => ({
      id: c.id,
      title: c.name,
      subtitle:
        c.turnover_minutes && c.turnover_minutes > 0
          ? `Cadeira ativa · Higienização ${c.turnover_minutes} min`
          : "Cadeira ativa",
    }));
  }, [groupBy, dentists, chairs]);

  const dayAppointmentsByCol = useMemo(() => {
    const map = new Map<string, PositionedAppointment[]>();
    for (const col of columns) {
      const colItems = appointments.filter((appt) => {
        const apptDate = utcIsoToLocalParts(appt.starts_at).date;
        if (apptDate !== selectedDate) return false;
        return groupBy === "dentist" ? appt.dentist_id === col.id : appt.chair_id === col.id;
      });
      map.set(col.id, layoutColumnAppointments(colItems));
    }
    return map;
  }, [appointments, columns, groupBy, selectedDate]);

  const dayBlocksByCol = useMemo(() => {
    const map = new Map<string, PositionedBlock[]>();
    const dayBlocks = expandedBlocks.filter((occ) => occ.date === selectedDate);
    for (const col of columns) {
      const colBlocks = dayBlocks.filter((occ) => {
        if (!occ.dentist_id && !occ.chair_id) return true;
        if (groupBy === "dentist") {
          return occ.dentist_id === col.id;
        }
        return occ.chair_id === col.id;
      });
      map.set(col.id, layoutColumnBlocks(colBlocks));
    }
    return map;
  }, [expandedBlocks, columns, groupBy, selectedDate]);

  if (viewMode === "week") {
    return (
      <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
        <div className="grid min-w-[780px] grid-cols-7 divide-x divide-border">
          {weekDates.map((dayDate) => {
            const { weekday, dayMonth } = formatLocalDateShortWeekdayBR(dayDate);
            const isToday = dayDate === todayDate;
            const isPastDay = dayDate < todayDate;
            const dayItems = appointments
              .filter((appt) => utcIsoToLocalParts(appt.starts_at).date === dayDate)
              .slice()
              .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
            const dayBlocks = expandedBlocks.filter((occ) => occ.date === dayDate);

            return (
              <div key={dayDate} className="flex min-h-[420px] flex-col">
                <div
                  className={cn(
                    "flex items-center justify-between border-b border-border px-3 py-2.5",
                    isToday ? "bg-primary-50" : "bg-muted/30",
                    dimPastSlots && isPastDay && "opacity-60",
                  )}
                >
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {weekday}
                    </span>
                    <span
                      className={cn(
                        "text-sm font-semibold",
                        isToday ? "text-primary-800" : "text-text-strong",
                      )}
                    >
                      {dayMonth}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateAtSlot({ date: dayDate })}
                    aria-label={`Novo agendamento em ${dayMonth}`}
                    className="grid h-7 w-7 place-items-center rounded-md border border-border bg-surface text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex-1 space-y-2 p-2">
                  {dayBlocks.map((occ) => {
                    const allowDeactivate = canDeactivateBlock?.(occ.block) ?? false;
                    return (
                      <div
                        key={occ.occurrenceKey}
                        data-schedule-block={occ.blockId}
                        style={HATCHED_BG_STYLE}
                        className={cn(
                          "rounded-lg border border-dashed p-2 text-left text-xs",
                          getBlockToneClass(occ.color_tone),
                        )}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-semibold">
                              <CalendarOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{occ.title}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] opacity-85">
                              {formatIsoTimeBR(occ.starts_at)}–{formatIsoTimeBR(occ.ends_at)}
                            </div>
                            <div className="truncate text-[10px] opacity-80">
                              {getBlockScopeLabel(occ, dentistsById, chairsById)}
                            </div>
                          </div>
                          {allowDeactivate && onDeactivateBlock ? (
                            <button
                              type="button"
                              onClick={() => onDeactivateBlock(occ.block)}
                              aria-label={`Desativar bloqueio ${occ.title}`}
                              title="Desativar bloqueio"
                              className="shrink-0 rounded p-0.5 transition-colors hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}

                  {dayItems.length === 0 && dayBlocks.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      Sem agendamentos
                    </p>
                  ) : (
                    dayItems.map((appt) => {
                      const patient = patientsById.get(appt.patient_id);
                      const dentist = dentistsById.get(appt.dentist_id);
                      const chair = chairsById.get(appt.chair_id);
                      const durationMin = getDurationMinutes(appt.starts_at, appt.ends_at);
                      const turnoverMin =
                        isOccupyingStatus(appt.status) && chair?.turnover_minutes
                          ? chair.turnover_minutes
                          : 0;
                      const isPast = Date.parse(appt.ends_at) <= nowMs;

                      return (
                        <div key={appt.id} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => onSelectAppointment(appt)}
                            data-past={isPast ? "true" : undefined}
                            data-dimmed={dimPastSlots && isPast ? "true" : undefined}
                            className={cn(
                              "w-full rounded-lg border p-2 text-left transition-shadow hover:shadow-sm",
                              getCardToneClass(appt.status),
                              dimPastSlots && isPast && "opacity-45 hover:opacity-80",
                            )}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-text-strong">
                              <span>
                                {formatIsoTimeBR(appt.starts_at)} ({durationMin}m)
                              </span>
                              {appt.arrived_at && (
                                <UserCheck
                                  className="h-3.5 w-3.5 text-success-700"
                                  aria-label="Paciente chegou"
                                />
                              )}
                            </div>
                            <div
                              className={cn(
                                "mt-0.5 truncate text-xs font-medium text-text-strong",
                                appt.status === "cancelado" && "line-through",
                              )}
                            >
                              {patient?.full_name ?? "Paciente"}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {dentist?.full_name ?? "Dentista"} · {chair?.name ?? "Cadeira"}
                            </div>
                            <div className="mt-1.5">
                              <StatusPill status={appt.status} className="px-2 py-0 text-[10px]" />
                            </div>
                          </button>

                          {turnoverMin > 0 ? (
                            <div
                              data-turnover-for={appt.id}
                              style={TURNOVER_HATCHED_BG_STYLE}
                              className="flex items-center gap-1 rounded border border-dashed border-sky-300/80 bg-sky-50/70 px-2 py-0.5 text-[10px] font-medium text-sky-900"
                            >
                              <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">Higienização · {turnoverMin} min</span>
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (columns.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
        Nenhuma coluna corresponde aos filtros aplicados.
      </div>
    );
  }

  return (
    <div className="overflow-auto rounded-xl border border-border bg-surface shadow-xs">
      <div
        className="grid min-w-fit"
        style={{ gridTemplateColumns: `72px repeat(${columns.length}, minmax(210px, 1fr))` }}
      >
        <div className="sticky left-0 top-0 z-20 border-b border-r border-border bg-muted/50 px-2 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Horário
        </div>
        {columns.map((col) => (
          <div
            key={col.id}
            className="sticky top-0 z-10 border-b border-r border-border bg-muted/50 px-3 py-2.5 last:border-r-0"
          >
            <div className="truncate text-sm font-semibold text-text-strong">{col.title}</div>
            <div className="truncate text-[11px] text-muted-foreground">{col.subtitle}</div>
          </div>
        ))}

        {/* Coluna de horários */}
        <div className="sticky left-0 z-10 border-r border-border bg-surface">
          {GRID_SLOTS.map((slot) => (
            <div
              key={slot}
              style={{ height: SLOT_HEIGHT_PX }}
              className="border-b border-border px-2 py-1.5 text-xs font-medium text-muted-foreground last:border-b-0"
            >
              {slot}
            </div>
          ))}
        </div>

        {/* Colunas de dentista ou cadeira */}
        {columns.map((col, colIdx) => {
          const positioned = dayAppointmentsByCol.get(col.id) ?? [];
          const positionedBlocks = dayBlocksByCol.get(col.id) ?? [];

          return (
            <div
              key={col.id}
              style={{ height: TIMELINE_TOTAL_HEIGHT }}
              className="relative border-r border-border last:border-r-0"
            >
              {GRID_SLOTS.map((slot) => {
                const slotStartIso = localDateTimeToUtcIso(selectedDate, slot);
                const slotEndIso = addMinutesToUtcIso(slotStartIso, SLOT_STEP_MIN);
                const isSlotPast = Date.parse(slotEndIso) <= nowMs;

                return (
                  <button
                    key={slot}
                    type="button"
                    style={{ height: SLOT_HEIGHT_PX }}
                    data-past={isSlotPast ? "true" : undefined}
                    data-dimmed={dimPastSlots && isSlotPast ? "true" : undefined}
                    onClick={() =>
                      onCreateAtSlot({
                        date: selectedDate,
                        startTime: slot,
                        ...(groupBy === "dentist" ? { dentistId: col.id } : { chairId: col.id }),
                      })
                    }
                    aria-label={`Novo agendamento para ${col.title} às ${slot}`}
                    className={cn(
                      "group flex w-full items-center justify-center border-b border-border/70 transition-colors last:border-b-0 hover:bg-primary-50/40 focus-visible:bg-primary-50/50",
                      dimPastSlots && isSlotPast && "bg-muted/35 opacity-50",
                    )}
                  >
                    <Plus
                      className="h-4 w-4 text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}

              {/* Bloqueios de horário hachurados */}
              {positionedBlocks.map(({ occurrence, topPx, heightPx }) => {
                const allowDeactivate = canDeactivateBlock?.(occurrence.block) ?? false;
                const isClinicWide = !occurrence.dentist_id && !occurrence.chair_id;
                const showDeactivateHere = allowDeactivate && (!isClinicWide || colIdx === 0);
                const isCompact = heightPx < 56;

                return (
                  <div
                    key={`${col.id}-${occurrence.occurrenceKey}`}
                    data-schedule-block={occurrence.blockId}
                    style={{
                      ...HATCHED_BG_STYLE,
                      top: topPx + 2,
                      height: heightPx,
                      left: "4px",
                      width: "calc(100% - 8px)",
                    }}
                    className={cn(
                      "absolute z-[5] flex flex-col justify-between overflow-hidden rounded-lg border border-dashed px-2.5 py-1.5 text-left",
                      getBlockToneClass(occurrence.color_tone),
                    )}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-semibold">
                          <CalendarOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{occurrence.title}</span>
                          {occurrence.recurrence !== "none" ? (
                            <Repeat
                              className="h-3 w-3 shrink-0 opacity-75"
                              aria-label={
                                occurrence.recurrence === "daily"
                                  ? "Bloqueio diário"
                                  : "Bloqueio semanal"
                              }
                            />
                          ) : null}
                        </div>
                        <div className="truncate text-[11px] opacity-85">
                          {formatIsoTimeBR(occurrence.starts_at)}–
                          {formatIsoTimeBR(occurrence.ends_at)}
                          {!isCompact
                            ? ` · ${getBlockScopeLabel(occurrence, dentistsById, chairsById)}`
                            : ""}
                        </div>
                      </div>

                      {showDeactivateHere && onDeactivateBlock ? (
                        <button
                          type="button"
                          onClick={() => onDeactivateBlock(occurrence.block)}
                          aria-label={`Desativar bloqueio ${occurrence.title}`}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded border border-current/20 bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                          <span>Desativar</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {/* Consultas e faixas sutis de higienização (turnover) */}
              {positioned.map(({ appointment, topPx, heightPx, laneIndex, laneCount }) => {
                const patient = patientsById.get(appointment.patient_id);
                const dentist = dentistsById.get(appointment.dentist_id);
                const chair = chairsById.get(appointment.chair_id);
                const durationMin = getDurationMinutes(appointment.starts_at, appointment.ends_at);
                const widthPct = 100 / laneCount;
                const leftPct = laneIndex * widthPct;
                const isSingleRow = heightPx < 48;
                const isCompactTwoRow = heightPx >= 48 && heightPx < 76;
                const isPast = Date.parse(appointment.ends_at) <= nowMs;

                const turnoverMin =
                  isOccupyingStatus(appointment.status) && chair?.turnover_minutes
                    ? chair.turnover_minutes
                    : 0;
                const endLocal = utcIsoToLocalParts(appointment.ends_at);
                const turnoverTopPx = Math.round(
                  ((endLocal.minutesFromMidnight - TIMELINE_START_MIN) / SLOT_STEP_MIN) *
                    SLOT_HEIGHT_PX,
                );
                const turnoverHeightPx =
                  turnoverMin > 0 && turnoverTopPx < TIMELINE_TOTAL_HEIGHT
                    ? Math.max(
                        18,
                        Math.min(
                          TIMELINE_TOTAL_HEIGHT - turnoverTopPx - 2,
                          Math.round((turnoverMin / SLOT_STEP_MIN) * SLOT_HEIGHT_PX) - 2,
                        ),
                      )
                    : 0;

                return (
                  <div key={appointment.id}>
                    <button
                      type="button"
                      onClick={() => onSelectAppointment(appointment)}
                      data-past={isPast ? "true" : undefined}
                      data-dimmed={dimPastSlots && isPast ? "true" : undefined}
                      style={{
                        top: topPx + 2,
                        height: heightPx,
                        left: `calc(${leftPct}% + 4px)`,
                        width: `calc(${widthPct}% - 8px)`,
                      }}
                      className={cn(
                        "absolute z-10 flex flex-col overflow-hidden rounded-lg border px-2.5 text-left shadow-xs transition-shadow hover:z-20 hover:shadow-md",
                        isSingleRow
                          ? "justify-center py-0.5"
                          : isCompactTwoRow
                            ? "justify-center gap-0.5 py-1"
                            : "justify-between py-1.5",
                        getCardToneClass(appointment.status),
                        dimPastSlots && isPast && "opacity-45 hover:opacity-80",
                      )}
                    >
                      {isSingleRow ? (
                        <div className="flex w-full min-w-0 items-center justify-between gap-1.5">
                          <span
                            className={cn(
                              "truncate text-xs font-semibold text-text-strong",
                              appointment.status === "cancelado" && "line-through",
                            )}
                          >
                            {patient?.full_name ?? "Paciente"} ·{" "}
                            {formatIsoTimeBR(appointment.starts_at)}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {appointment.arrived_at && (
                              <UserCheck
                                className="h-3.5 w-3.5 shrink-0 text-success-700"
                                aria-label="Chegada registrada"
                              />
                            )}
                            <StatusPill
                              status={appointment.status}
                              className="px-1.5 py-0 text-[10px] leading-4"
                            />
                          </div>
                        </div>
                      ) : isCompactTwoRow ? (
                        <>
                          <div className="flex w-full min-w-0 items-center justify-between gap-1.5">
                            <span
                              className={cn(
                                "truncate text-xs font-semibold leading-4 text-text-strong",
                                appointment.status === "cancelado" && "line-through",
                              )}
                            >
                              {patient?.full_name ?? "Paciente"}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {appointment.arrived_at && (
                                <UserCheck
                                  className="h-3.5 w-3.5 shrink-0 text-success-700"
                                  aria-label="Chegada registrada"
                                />
                              )}
                              <StatusPill
                                status={appointment.status}
                                className="px-2 py-0 text-[10px] leading-4"
                              />
                            </div>
                          </div>
                          <div className="truncate text-[11px] leading-4 text-muted-foreground">
                            {formatIsoTimeBR(appointment.starts_at)}–
                            {formatIsoTimeBR(appointment.ends_at)} ({durationMin}m) ·{" "}
                            {groupBy === "dentist"
                              ? (chair?.name ?? "Cadeira")
                              : (dentist?.full_name ?? "Dentista")}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={cn(
                                  "truncate text-xs font-semibold text-text-strong",
                                  appointment.status === "cancelado" && "line-through",
                                )}
                              >
                                {patient?.full_name ?? "Paciente"}
                              </span>
                              {appointment.arrived_at && (
                                <UserCheck
                                  className="h-3.5 w-3.5 shrink-0 text-success-700"
                                  aria-label="Chegada registrada"
                                />
                              )}
                            </div>
                            <div className="truncate text-[11px] text-muted-foreground">
                              {formatIsoTimeBR(appointment.starts_at)}–
                              {formatIsoTimeBR(appointment.ends_at)} ({durationMin}m) ·{" "}
                              {groupBy === "dentist"
                                ? (chair?.name ?? "Cadeira")
                                : (dentist?.full_name ?? "Dentista")}
                            </div>
                          </div>

                          <div className="mt-1">
                            <StatusPill
                              status={appointment.status}
                              className="px-2 py-0 text-[10px]"
                            />
                          </div>
                        </>
                      )}
                    </button>

                    {turnoverMin > 0 && turnoverHeightPx > 0 ? (
                      <div
                        data-turnover-for={appointment.id}
                        style={{
                          ...TURNOVER_HATCHED_BG_STYLE,
                          top: turnoverTopPx + 1,
                          height: turnoverHeightPx,
                          left: `calc(${leftPct}% + 4px)`,
                          width: `calc(${widthPct}% - 8px)`,
                        }}
                        className="pointer-events-none absolute z-[6] flex items-center gap-1 overflow-hidden rounded-md border border-dashed border-sky-300/90 bg-sky-50/75 px-2 text-[10px] font-medium text-sky-900"
                      >
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Higienização · {turnoverMin} min
                          {groupBy === "dentist" && chair ? ` (${chair.name})` : ""}
                        </span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
