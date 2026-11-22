import { useMemo, useState, type ReactNode } from "react";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Plus,
  Search,
  Users,
} from "lucide-react";
import type {
  Appointment,
  AppointmentStatus,
  Chair,
  ID,
  Patient,
  User,
} from "@/shared/types/domain";
import { getTodayLocalDate } from "@/shared/lib/date";
import { useSessionQuery } from "@/features/auth";
import { usePatientsQuery } from "@/features/patients";
import { isOccupyingStatus } from "@/features/schedule/lib/schedule-rules";
import {
  addDaysToLocalDate,
  formatIsoDateBR,
  formatIsoTimeBR,
  formatLocalDateLongBR,
  getDurationMinutes,
  getWeekDates,
} from "@/features/schedule/lib/schedule-time";
import {
  useAppointmentsQuery,
  useChairsQuery,
  useDentistsQuery,
} from "@/features/schedule/hooks/use-schedule";
import {
  AppointmentDialog,
  type AppointmentSlotPrefill,
} from "@/features/schedule/components/AppointmentDialog";
import { AppointmentDetailDialog } from "@/features/schedule/components/AppointmentDetailDialog";
import {
  ScheduleGrid,
  type ScheduleGroupBy,
  type ScheduleViewMode,
} from "@/features/schedule/components/ScheduleGrid";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const todayDate = useMemo(
    () => getTodayLocalDate(nowProvider ? nowProvider() : new Date()),
    [nowProvider],
  );

  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [viewMode, setViewMode] = useState<ScheduleViewMode>("day");
  const [groupBy, setGroupBy] = useState<ScheduleGroupBy>("dentist");
  const [dentistFilter, setDentistFilter] = useState<string>("all");
  const [chairFilter, setChairFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "reschedule">("create");
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [slotPrefill, setSlotPrefill] = useState<AppointmentSlotPrefill | null>(null);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const fromDate = viewMode === "day" ? selectedDate : weekDates[0];
  const toDate = viewMode === "day" ? selectedDate : weekDates[6];

  const { data: chairs = [] } = useChairsQuery();
  const { data: dentists = [] } = useDentistsQuery();
  const { data: patients = [] } = usePatientsQuery({ includeInactive: true });
  const { data: allRangeAppointments = [], isLoading } = useAppointmentsQuery({
    fromDate,
    toDate,
  });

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

  if (!session) {
    return null;
  }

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
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          Filtros da agenda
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
        <section aria-label="Grade da agenda">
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
              appointments={filteredAppointments}
              dentists={visibleDentists}
              chairs={visibleChairs}
              patientsById={patientsById}
              dentistsById={dentistsById}
              chairsById={chairsById}
              onSelectAppointment={(appt) => setSelectedAppointment(appt)}
              onCreateAtSlot={(prefill) => openCreateDialog(prefill)}
            />
          )}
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
              {filteredAppointments.length} registro(s)
            </p>
          </div>
          <div className="max-h-[640px] divide-y divide-border overflow-y-auto">
            {filteredAppointments.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Nenhum agendamento para os filtros selecionados.
              </div>
            ) : (
              filteredAppointments.map((appt) => {
                const patient = patientsById.get(appt.patient_id);
                const dentist = dentistsById.get(appt.dentist_id);
                const chair = chairsById.get(appt.chair_id);
                const durationMin = getDurationMinutes(appt.starts_at, appt.ends_at);
                return (
                  <button
                    key={appt.id}
                    type="button"
                    onClick={() => setSelectedAppointment(appt)}
                    className="block w-full px-4 py-3 text-left transition-colors hover:bg-muted/40"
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
        clinicId={session.clinic.id}
        currentUser={session.user}
        onSaved={(saved) => {
          if (selectedAppointment?.id === saved.id) {
            setSelectedAppointment(saved);
          }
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
