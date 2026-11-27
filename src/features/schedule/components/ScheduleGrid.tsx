import { useMemo } from "react";
import { Plus, UserCheck } from "lucide-react";
import type { Appointment, Chair, ID, LocalDate, Patient, User } from "@/shared/types/domain";
import { cn } from "@/lib/utils";
import { StatusPill } from "@/shared/components/StatusPill";
import {
  GRID_SLOTS,
  GRID_START_HOUR,
  SLOT_STEP_MIN,
  formatIsoTimeBR,
  formatLocalDateShortWeekdayBR,
  getDurationMinutes,
  getWeekDates,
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
  dentists: User[];
  chairs: Chair[];
  patientsById: ReadonlyMap<ID, Patient>;
  dentistsById: ReadonlyMap<ID, User>;
  chairsById: ReadonlyMap<ID, Chair>;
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

interface PositionedAppointment {
  appointment: Appointment;
  topPx: number;
  heightPx: number;
  laneIndex: number;
  laneCount: number;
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

export function ScheduleGrid({
  viewMode,
  groupBy,
  selectedDate,
  todayDate,
  appointments,
  dentists,
  chairs,
  patientsById,
  dentistsById,
  chairsById,
  onSelectAppointment,
  onCreateAtSlot,
}: ScheduleGridProps) {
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
      subtitle: "Cadeira ativa",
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

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  if (viewMode === "week") {
    return (
      <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
        <div className="grid min-w-[780px] grid-cols-7 divide-x divide-border">
          {weekDates.map((dayDate) => {
            const { weekday, dayMonth } = formatLocalDateShortWeekdayBR(dayDate);
            const isToday = dayDate === todayDate;
            const dayItems = appointments
              .filter((appt) => utcIsoToLocalParts(appt.starts_at).date === dayDate)
              .slice()
              .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

            return (
              <div key={dayDate} className="flex min-h-[420px] flex-col">
                <div
                  className={cn(
                    "flex items-center justify-between border-b border-border px-3 py-2.5",
                    isToday ? "bg-primary-50" : "bg-muted/30",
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
                  {dayItems.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      Sem agendamentos
                    </p>
                  ) : (
                    dayItems.map((appt) => {
                      const patient = patientsById.get(appt.patient_id);
                      const dentist = dentistsById.get(appt.dentist_id);
                      const chair = chairsById.get(appt.chair_id);
                      const durationMin = getDurationMinutes(appt.starts_at, appt.ends_at);
                      return (
                        <button
                          key={appt.id}
                          type="button"
                          onClick={() => onSelectAppointment(appt)}
                          className={cn(
                            "w-full rounded-lg border p-2 text-left transition-shadow hover:shadow-sm",
                            getCardToneClass(appt.status),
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
        {columns.map((col) => {
          const positioned = dayAppointmentsByCol.get(col.id) ?? [];
          return (
            <div
              key={col.id}
              style={{ height: TIMELINE_TOTAL_HEIGHT }}
              className="relative border-r border-border last:border-r-0"
            >
              {GRID_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  style={{ height: SLOT_HEIGHT_PX }}
                  onClick={() =>
                    onCreateAtSlot({
                      date: selectedDate,
                      startTime: slot,
                      ...(groupBy === "dentist" ? { dentistId: col.id } : { chairId: col.id }),
                    })
                  }
                  aria-label={`Novo agendamento para ${col.title} às ${slot}`}
                  className="group flex w-full items-center justify-center border-b border-border/70 transition-colors last:border-b-0 hover:bg-primary-50/40 focus-visible:bg-primary-50/50"
                >
                  <Plus
                    className="h-4 w-4 text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                    aria-hidden="true"
                  />
                </button>
              ))}

              {positioned.map(({ appointment, topPx, heightPx, laneIndex, laneCount }) => {
                const patient = patientsById.get(appointment.patient_id);
                const dentist = dentistsById.get(appointment.dentist_id);
                const chair = chairsById.get(appointment.chair_id);
                const durationMin = getDurationMinutes(appointment.starts_at, appointment.ends_at);
                const widthPct = 100 / laneCount;
                const leftPct = laneIndex * widthPct;
                const isSingleRow = heightPx < 48;
                const isCompactTwoRow = heightPx >= 48 && heightPx < 76;

                return (
                  <button
                    key={appointment.id}
                    type="button"
                    onClick={() => onSelectAppointment(appointment)}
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
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
