import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Ban,
  CalendarDays,
  CalendarOff,
  CalendarSearch,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Filter,
  Play,
  Plus,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Appointment,
  AppointmentStatus,
  Chair,
  ID,
  LocalDate,
  Patient,
  ScheduleBlock,
  User,
} from "@/shared/types/domain";
import { getTodayLocalDate, isValidLocalDate } from "@/shared/lib/date";
import { cn } from "@/lib/utils";
import { canManageAppointment, hasPermission, useSessionQuery } from "@/features/auth";
import { usePatientsQuery } from "@/features/patients";
import {
  expandScheduleBlocksForRange,
  isOccupyingStatus,
} from "@/features/schedule/lib/schedule-rules";
import {
  addDaysToLocalDate,
  formatIsoDateBR,
  formatIsoTimeBR,
  formatLocalDateLongBR,
  getDurationMinutes,
  getWeekDates,
  isValidTimeHHmm,
  utcIsoToLocalParts,
} from "@/features/schedule/lib/schedule-time";
import {
  useAppointmentsQuery,
  useChairsQuery,
  useDeactivateScheduleBlockMutation,
  useDentistsQuery,
  useScheduleBlocksQuery,
  useTransitionAppointmentStatusMutation,
} from "@/features/schedule/hooks/use-schedule";
import {
  AppointmentDialog,
  type AppointmentSlotPrefill,
} from "@/features/schedule/components/AppointmentDialog";
import { AppointmentDetailDialog } from "@/features/schedule/components/AppointmentDetailDialog";
import { ScheduleBlockDialog } from "@/features/schedule/components/ScheduleBlockDialog";
import { FindSlotDialog } from "@/features/schedule/components/FindSlotDialog";
import {
  ScheduleGrid,
  type ScheduleGroupBy,
  type ScheduleViewMode,
} from "@/features/schedule/components/ScheduleGrid";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "all", label: "Todos os status" },
  { value: "occupying", label: "Somente ocupantes" },
  { value: "agendado", label: "Agendado" },
  { value: "confirmado", label: "Confirmado" },
  { value: "em_atendimento", label: "Em atendimento" },
  { value: "concluido", label: "Concluído" },
  { value: "faltou", label: "Faltou" },
  { value: "cancelado", label: "Cancelado" },
];

export function SchedulePage({ nowProvider }: { nowProvider?: () => Date } = {}) {
  const { data: session } = useSessionQuery();
  const [searchParams, setSearchParams] = useSearchParams();

  const now = useMemo(() => (nowProvider ? nowProvider() : new Date()), [nowProvider]);
  const todayDate = useMemo(() => getTodayLocalDate(now), [now]);

  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [viewMode, setViewMode] = useState<ScheduleViewMode>("day");
  const [groupBy, setGroupBy] = useState<ScheduleGroupBy>("dentist");
  const [dentistFilter, setDentistFilter] = useState<string>("all");
  const [chairFilter, setChairFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [hideCancelledAndMissed, setHideCancelledAndMissed] = useState(false);
  const [dimPastSlots, setDimPastSlots] = useState(false);
  const [waitingExpanded, setWaitingExpanded] = useState(true);

  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "reschedule">("create");
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [slotPrefill, setSlotPrefill] = useState<AppointmentSlotPrefill | null>(null);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [findSlotOpen, setFindSlotOpen] = useState(false);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const fromDate = viewMode === "day" ? selectedDate : weekDates[0];
  const toDate = viewMode === "day" ? selectedDate : weekDates[6];

  const { data: chairs = [], isSuccess: chairsLoaded } = useChairsQuery();
  const { data: dentists = [], isSuccess: dentistsLoaded } = useDentistsQuery();
  const { data: patients = [], isSuccess: patientsLoaded } = usePatientsQuery({
    includeInactive: true,
  });
  const { data: allRangeAppointments = [], isLoading } = useAppointmentsQuery({
    fromDate,
    toDate,
  });
  const { data: todayAppointments = [] } = useAppointmentsQuery({
    fromDate: todayDate,
    toDate: todayDate,
  });
  const { data: scheduleBlocks = [] } = useScheduleBlocksQuery({
    fromDate,
    toDate,
  });

  const transitionStatusMutation = useTransitionAppointmentStatusMutation();
  const deactivateBlockMutation = useDeactivateScheduleBlockMutation();

  // Consome handoff de URL: /agenda?novo=1&patientId=<id>&dentistId=<id?>&duration=<min?>&reason=<str?>
  useEffect(() => {
    if (!session || !patientsLoaded || !dentistsLoaded || !chairsLoaded) return;
    if (searchParams.get("novo") !== "1") return;

    const rawDate = searchParams.get("date");
    const rawStartTime = searchParams.get("startTime");
    const rawPatientId = searchParams.get("patientId")?.trim() || undefined;
    const rawDentistId = searchParams.get("dentistId")?.trim() || undefined;
    const rawChairId = searchParams.get("chairId")?.trim() || undefined;
    const rawDuration = searchParams.get("duration");
    const rawReason = searchParams.get("reason")?.trim() || undefined;

    const parsedDuration = rawDuration ? Number(rawDuration) : undefined;
    const targetDate: LocalDate = rawDate && isValidLocalDate(rawDate) ? rawDate : selectedDate;

    if (targetDate !== selectedDate) {
      setSelectedDate(targetDate);
    }

    setDialogMode("create");
    setRescheduleTarget(null);
    setSlotPrefill({
      date: targetDate,
      startTime: rawStartTime && isValidTimeHHmm(rawStartTime) ? rawStartTime : undefined,
      patientId: rawPatientId,
      dentistId: rawDentistId,
      chairId: rawChairId,
      durationMin:
        parsedDuration !== undefined && Number.isFinite(parsedDuration) && parsedDuration > 0
          ? parsedDuration
          : undefined,
      reason: rawReason,
    });
    setDialogOpen(true);
    setSearchParams({}, { replace: true });
  }, [
    session,
    patientsLoaded,
    dentistsLoaded,
    chairsLoaded,
    searchParams,
    selectedDate,
    setSearchParams,
  ]);

  const patientsById = useMemo(
    () => new Map<ID, Patient>(patients.map((p) => [p.id, p])),
    [patients],
  );
  const dentistsById = useMemo(() => new Map<ID, User>(dentists.map((d) => [d.id, d])), [dentists]);
  const chairsById = useMemo(() => new Map<ID, Chair>(chairs.map((c) => [c.id, c])), [chairs]);

  const visibleDentists = useMemo(
    () => (dentistFilter === "all" ? dentists : dentists.filter((d) => d.id === dentistFilter)),
    [dentists, dentistFilter],
  );
  const visibleChairs = useMemo(
    () => (chairFilter === "all" ? chairs : chairs.filter((c) => c.id === chairFilter)),
    [chairs, chairFilter],
  );

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRangeAppointments.filter((appt) => {
      if (dentistFilter !== "all" && appt.dentist_id !== dentistFilter) return false;
      if (chairFilter !== "all" && appt.chair_id !== chairFilter) return false;
      if (statusFilter === "occupying") {
        if (!isOccupyingStatus(appt.status)) return false;
      } else if (statusFilter !== "all" && appt.status !== (statusFilter as AppointmentStatus)) {
        return false;
      }

      if (q) {
        const patient = patientsById.get(appt.patient_id);
        const dentist = dentistsById.get(appt.dentist_id);
        const chair = chairsById.get(appt.chair_id);
        const haystack = [
          patient?.full_name ?? "",
          patient?.guardian?.full_name ?? "",
          dentist?.full_name ?? "",
          chair?.name ?? "",
          appt.reason ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    allRangeAppointments,
    dentistFilter,
    chairFilter,
    statusFilter,
    search,
    patientsById,
    dentistsById,
    chairsById,
  ]);

  const displayedAppointments = useMemo(() => {
    if (!hideCancelledAndMissed) {
      return filteredAppointments;
    }
    return filteredAppointments.filter(
      (appt) => appt.status !== "cancelado" && appt.status !== "faltou",
    );
  }, [filteredAppointments, hideCancelledAndMissed]);

  const waitingAppointments = useMemo(() => {
    return todayAppointments
      .filter((appt) => {
        if (!appt.arrived_at) return false;
        if (appt.status !== "agendado" && appt.status !== "confirmado") return false;
        return utcIsoToLocalParts(appt.starts_at).date === todayDate;
      })
      .slice()
      .sort(
        (a, b) => Date.parse(a.arrived_at ?? a.starts_at) - Date.parse(b.arrived_at ?? b.starts_at),
      );
  }, [todayAppointments, todayDate]);

  const chairOnlyBlocksCountInDentistView = useMemo(() => {
    if (viewMode !== "day" || groupBy !== "dentist") return 0;
    const expanded = expandScheduleBlocksForRange(scheduleBlocks, selectedDate, selectedDate);
    return expanded.filter((occ) => Boolean(occ.chair_id) && !occ.dentist_id).length;
  }, [viewMode, groupBy, scheduleBlocks, selectedDate]);

  const kpis = useMemo(() => {
    const occupying = filteredAppointments.filter((a) => isOccupyingStatus(a.status)).length;
    const confirmed = filteredAppointments.filter((a) => a.status === "confirmado").length;
    const completed = filteredAppointments.filter((a) => a.status === "concluido").length;
    const released = filteredAppointments.filter(
      (a) => a.status === "cancelado" || a.status === "faltou",
    ).length;
    return { occupying, confirmed, completed, released };
  }, [filteredAppointments]);

  const navigatePeriod = (delta: number) => {
    const stepDays = viewMode === "week" ? delta * 7 : delta;
    setSelectedDate((current) => addDaysToLocalDate(current, stepDays));
  };

  const openCreateDialog = (prefill?: AppointmentSlotPrefill) => {
    setDialogMode("create");
    setRescheduleTarget(null);
    setSlotPrefill(prefill ?? { date: selectedDate });
    setDialogOpen(true);
  };

  const openRescheduleDialog = (appointment: Appointment) => {
    setDialogMode("reschedule");
    setRescheduleTarget(appointment);
    setSlotPrefill(null);
    setDialogOpen(true);
  };

  const handleQuickStartAttendance = async (appt: Appointment) => {
    try {
      if (appt.status === "agendado") {
        await transitionStatusMutation.mutateAsync({
          id: appt.id,
          nextStatus: "confirmado",
        });
      }
      const updated = await transitionStatusMutation.mutateAsync({
        id: appt.id,
        nextStatus: "em_atendimento",
      });
      if (selectedAppointment?.id === updated.id) {
        setSelectedAppointment(updated);
      }
      toast.success("Atendimento iniciado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível iniciar o atendimento.");
    }
  };

  const canDeactivateBlock = (block: ScheduleBlock): boolean => {
    if (!session) return false;
    if (hasPermission(session.user, "schedule:manage_all")) {
      return true;
    }
    return (
      hasPermission(session.user, "schedule:manage_own") &&
      Boolean(block.dentist_id) &&
      block.dentist_id === session.user.id
    );
  };

  const handleDeactivateBlock = async (block: ScheduleBlock) => {
    try {
      await deactivateBlockMutation.mutateAsync(block.id);
      toast.success(`Bloqueio "${block.title}" desativado.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível desativar o bloqueio.");
    }
  };

  if (!session) {
    return null;
  }

  const nowMs = now.getTime();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-strong">
            Agenda por Dentista e Cadeira
          </h1>
          <p className="mt-1 text-sm capitalize text-muted-foreground">
            {viewMode === "day"
              ? formatLocalDateLongBR(selectedDate)
              : `Semana de ${formatIsoDateBR(weekDates[0] + "T12:00:00Z")} a ${formatIsoDateBR(weekDates[6] + "T12:00:00Z")}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "day" ? "default" : "ghost"}
              onClick={() => setViewMode("day")}
            >
              Dia
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "week" ? "default" : "ghost"}
              onClick={() => setViewMode("week")}
            >
              Semana
            </Button>
          </div>

          {viewMode === "day" && (
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <Button
                type="button"
                size="sm"
                variant={groupBy === "dentist" ? "secondary" : "ghost"}
                onClick={() => setGroupBy("dentist")}
              >
                Por Dentista
              </Button>
              <Button
                type="button"
                size="sm"
                variant={groupBy === "chair" ? "secondary" : "ghost"}
                onClick={() => setGroupBy("chair")}
              >
                Por Cadeira
              </Button>
            </div>
          )}

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => navigatePeriod(-1)}
              aria-label={viewMode === "week" ? "Semana anterior" : "Dia anterior"}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button type="button" variant="outline" onClick={() => setSelectedDate(todayDate)}>
              <CalendarDays className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Hoje
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => navigatePeriod(1)}
              aria-label={viewMode === "week" ? "Próxima semana" : "Próximo dia"}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button type="button" variant="outline" onClick={() => setFindSlotOpen(true)}>
            <CalendarSearch className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Encontrar horário
          </Button>

          <Button type="button" variant="outline" onClick={() => setBlockDialogOpen(true)}>
            <CalendarOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Bloquear horário
          </Button>

          <Button type="button" onClick={() => openCreateDialog({ date: selectedDate })}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Novo agendamento
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={<Users className="h-4 w-4 text-primary" aria-hidden="true" />}
          label="Horários ocupados"
          value={kpis.occupying}
        />
        <KpiCard
          icon={<CheckCircle2 className="h-4 w-4 text-success-700" aria-hidden="true" />}
          label="Confirmados"
          value={kpis.confirmed}
        />
        <KpiCard
          icon={<Clock className="h-4 w-4 text-primary" aria-hidden="true" />}
          label="Concluídos"
          value={kpis.completed}
        />
        <KpiCard
          icon={<Ban className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
          label="Faltas / Cancelados"
          value={kpis.released}
        />
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Filtros da agenda
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2">
              <Switch
                id="toggle-hide-cancelled"
                checked={hideCancelledAndMissed}
                onCheckedChange={setHideCancelledAndMissed}
              />
              <Label
                htmlFor="toggle-hide-cancelled"
                className="cursor-pointer text-xs font-medium text-muted-foreground"
              >
                Ocultar cancelados/faltas
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="toggle-dim-past"
                checked={dimPastSlots}
                onCheckedChange={setDimPastSlots}
              />
              <Label
                htmlFor="toggle-dim-past"
                className="cursor-pointer text-xs font-medium text-muted-foreground"
              >
                Atenuar horários passados
              </Label>
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar paciente, responsável ou motivo..."
              aria-label="Buscar na agenda"
              className="pl-9"
            />
          </div>

          <Select value={dentistFilter} onValueChange={setDentistFilter}>
            <SelectTrigger aria-label="Filtrar por dentista">
              <SelectValue placeholder="Dentista" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os dentistas</SelectItem>
              {dentists.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={chairFilter} onValueChange={setChairFilter}>
            <SelectTrigger aria-label="Filtrar por cadeira">
              <SelectValue placeholder="Cadeira" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as cadeiras</SelectItem>
              {chairs.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Filtrar por status">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <section aria-label="Grade da agenda" className="space-y-3">
          {chairOnlyBlocksCountInDentistView > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
              <span>
                Há {chairOnlyBlocksCountInDentistView} bloqueio(s) específico(s) de cadeira neste
                dia.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setGroupBy("chair")}
              >
                Ver por cadeira
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
              Carregando agenda...
            </div>
          ) : (
            <ScheduleGrid
              viewMode={viewMode}
              groupBy={groupBy}
              selectedDate={selectedDate}
              todayDate={todayDate}
              appointments={displayedAppointments}
              blocks={scheduleBlocks}
              dentists={visibleDentists}
              chairs={visibleChairs}
              patientsById={patientsById}
              dentistsById={dentistsById}
              chairsById={chairsById}
              dentistFilter={dentistFilter}
              chairFilter={chairFilter}
              dimPastSlots={dimPastSlots}
              now={now}
              canDeactivateBlock={canDeactivateBlock}
              onDeactivateBlock={(block) => void handleDeactivateBlock(block)}
              onSelectAppointment={(appt) => setSelectedAppointment(appt)}
              onCreateAtSlot={(prefill) => openCreateDialog(prefill)}
            />
          )}
        </section>

        <div className="space-y-4">
          <section
            aria-label="Pacientes aguardando"
            className="rounded-xl border border-border bg-surface shadow-xs"
          >
            <button
              type="button"
              aria-expanded={waitingExpanded}
              onClick={() => setWaitingExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 border-b border-border px-4 py-3 text-left transition-colors hover:bg-muted/30"
            >
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-success-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-text-strong">Pacientes Aguardando</h2>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-success-50 px-1.5 text-xs font-semibold text-success-700">
                  {waitingAppointments.length}
                </span>
              </div>
              {waitingExpanded ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              )}
            </button>

            {waitingExpanded ? (
              <div className="divide-y divide-border">
                {waitingAppointments.length === 0 ? (
                  <div className="px-4 py-4 text-center text-xs text-muted-foreground">
                    Nenhum paciente aguardando na recepção hoje.
                  </div>
                ) : (
                  waitingAppointments.map((appt) => {
                    const patient = patientsById.get(appt.patient_id);
                    const dentist = dentistsById.get(appt.dentist_id);
                    const chair = chairsById.get(appt.chair_id);
                    const arrivedMs = appt.arrived_at ? Date.parse(appt.arrived_at) : nowMs;
                    const waitMinutes = Math.max(0, Math.floor((nowMs - arrivedMs) / 60_000));
                    const canStart = canManageAppointment(session.user, appt.dentist_id);

                    return (
                      <div key={appt.id} className="space-y-2 px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-text-strong">
                              {patient?.full_name ?? "Paciente"}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {dentist?.full_name ?? "Dentista"} · {chair?.name ?? "Cadeira"}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            {waitMinutes} min
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground">
                            Chegada às{" "}
                            {appt.arrived_at ? formatIsoTimeBR(appt.arrived_at) : "--:--"}
                            {" · "}Consulta {formatIsoTimeBR(appt.starts_at)}
                          </span>

                          {canStart ? (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              disabled={transitionStatusMutation.isPending}
                              onClick={() => void handleQuickStartAttendance(appt)}
                            >
                              <Play className="mr-1 h-3 w-3" aria-hidden="true" />
                              Iniciar atendimento
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : null}
          </section>

          <aside
            aria-label="Lista de agendamentos do período"
            className="rounded-xl border border-border bg-surface shadow-xs"
          >
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-text-strong">
                {viewMode === "day" ? "Agendamentos do dia" : "Agendamentos da semana"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {displayedAppointments.length} registro(s)
              </p>
            </div>
            <div className="max-h-[640px] divide-y divide-border overflow-y-auto">
              {displayedAppointments.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Nenhum agendamento para os filtros selecionados.
                </div>
              ) : (
                displayedAppointments.map((appt) => {
                  const patient = patientsById.get(appt.patient_id);
                  const dentist = dentistsById.get(appt.dentist_id);
                  const chair = chairsById.get(appt.chair_id);
                  const durationMin = getDurationMinutes(appt.starts_at, appt.ends_at);
                  const isPast = Date.parse(appt.ends_at) <= nowMs;

                  return (
                    <button
                      key={appt.id}
                      type="button"
                      data-past={isPast ? "true" : undefined}
                      data-dimmed={dimPastSlots && isPast ? "true" : undefined}
                      onClick={() => setSelectedAppointment(appt)}
                      className={cn(
                        "block w-full px-4 py-3 text-left transition-colors hover:bg-muted/40",
                        dimPastSlots && isPast && "opacity-50 hover:opacity-85",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-text-strong">
                          {viewMode === "week" ? `${formatIsoDateBR(appt.starts_at)} · ` : ""}
                          {formatIsoTimeBR(appt.starts_at)} ({durationMin}m)
                        </span>
                        <StatusPill status={appt.status} />
                      </div>
                      <div className="mt-1 truncate text-sm font-medium text-text-strong">
                        {patient?.full_name ?? "Paciente"}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {dentist?.full_name ?? "Dentista"} · {chair?.name ?? "Cadeira"}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>

      <AppointmentDetailDialog
        appointment={selectedAppointment}
        open={selectedAppointment !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedAppointment(null);
        }}
        patient={selectedAppointment ? patientsById.get(selectedAppointment.patient_id) : undefined}
        dentist={selectedAppointment ? dentistsById.get(selectedAppointment.dentist_id) : undefined}
        chair={selectedAppointment ? chairsById.get(selectedAppointment.chair_id) : undefined}
        clinicName={session.clinic.name}
        currentUser={session.user}
        onUpdated={(updated) => setSelectedAppointment(updated)}
        onRequestReschedule={openRescheduleDialog}
      />

      <AppointmentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        appointment={rescheduleTarget}
        prefill={slotPrefill}
        patients={patients}
        dentists={dentists}
        chairs={chairs}
        existingAppointments={allRangeAppointments}
        scheduleBlocks={scheduleBlocks}
        clinicId={session.clinic.id}
        currentUser={session.user}
        onSaved={(saved) => {
          if (selectedAppointment?.id === saved.id) {
            setSelectedAppointment(saved);
          }
        }}
      />

      <ScheduleBlockDialog
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
        defaultDate={selectedDate}
        dentists={dentists}
        chairs={chairs}
        currentUser={session.user}
      />

      <FindSlotDialog
        open={findSlotOpen}
        onOpenChange={setFindSlotOpen}
        initialDate={selectedDate}
        todayDate={todayDate}
        now={now}
        clinicId={session.clinic.id}
        dentists={dentists}
        chairs={chairs}
        currentUser={session.user}
        onSelectSlot={(prefill) => {
          if (prefill.date && prefill.date !== selectedDate) {
            setSelectedDate(prefill.date);
          }
          openCreateDialog(prefill);
        }}
      />
    </div>
  );
}

function KpiCard({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-2 font-display text-2xl font-bold text-text-strong">{value}</div>
    </div>
  );
}
