import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Clock } from "lucide-react";
import { toast } from "sonner";
import type { Appointment, Chair, ID, Patient, ScheduleBlock, User } from "@/shared/types/domain";
import { hasPermission } from "@/features/auth";
import { findScheduleConflict } from "@/features/schedule/lib/schedule-rules";
import {
  DURATION_OPTIONS,
  DURATION_STEP_MIN,
  MAX_DURATION_MIN,
  MIN_DURATION_MIN,
  START_TIME_OPTIONS,
  addMinutesToUtcIso,
  formatIsoTimeBR,
  isValidTimeHHmm,
  localDateTimeToUtcIso,
} from "@/features/schedule/lib/schedule-time";
import { isValidLocalDate } from "@/shared/lib/date";
import {
  appointmentFormSchema,
  appointmentToFormValues,
  type AppointmentFormValues,
  type AppointmentSlotPrefill,
} from "@/features/schedule/schemas/appointment.schema";
import {
  useCreateAppointmentMutation,
  useRescheduleAppointmentMutation,
} from "@/features/schedule/hooks/use-schedule";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type { AppointmentSlotPrefill };

interface AppointmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "reschedule";
  appointment?: Appointment | null;
  prefill?: AppointmentSlotPrefill | null;
  patients: Patient[];
  dentists: User[];
  chairs: Chair[];
  existingAppointments: Appointment[];
  scheduleBlocks?: readonly ScheduleBlock[];
  clinicId: ID;
  currentUser: User;
  onSaved?: (saved: Appointment) => void;
}

export function AppointmentDialog({
  open,
  onOpenChange,
  mode,
  appointment,
  prefill,
  patients,
  dentists,
  chairs,
  existingAppointments,
  scheduleBlocks = [],
  clinicId,
  currentUser,
  onSaved,
}: AppointmentDialogProps) {
  const createMutation = useCreateAppointmentMutation();
  const rescheduleMutation = useRescheduleAppointmentMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const prevOpenRef = useRef(false);

  useLayoutEffect(() => {
    if (open && !prevOpenRef.current && typeof document !== "undefined") {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    prevOpenRef.current = open;
  }, [open]);

  const canManageAll = hasPermission(currentUser, "schedule:manage_all");
  const isReschedule = mode === "reschedule" && Boolean(appointment);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentFormSchema),
    defaultValues: appointmentToFormValues(isReschedule ? appointment : null, prefill ?? undefined),
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    const defaults = appointmentToFormValues(
      isReschedule ? appointment : null,
      prefill ?? undefined,
    );
    if (!isReschedule && !canManageAll && currentUser.roles.includes("dentista")) {
      defaults.dentist_id = currentUser.id;
    }
    reset(defaults);
  }, [open, isReschedule, appointment, prefill, canManageAll, currentUser, reset]);

  const watchedDentistId = watch("dentist_id");
  const watchedChairId = watch("chair_id");
  const watchedDate = watch("date");
  const watchedStartTime = watch("start_time");
  const watchedDuration = Number(watch("duration_min"));

  const chairTurnoverById = useMemo(
    () => new Map<ID, number>(chairs.map((c) => [c.id, c.turnover_minutes ?? 0])),
    [chairs],
  );

  const selectedChairTurnover = watchedChairId ? (chairTurnoverById.get(watchedChairId) ?? 0) : 0;

  const durationOptions = useMemo(() => {
    const base = new Set<number>(DURATION_OPTIONS);
    if (
      Number.isInteger(watchedDuration) &&
      watchedDuration >= MIN_DURATION_MIN &&
      watchedDuration <= MAX_DURATION_MIN &&
      watchedDuration % DURATION_STEP_MIN === 0
    ) {
      base.add(watchedDuration);
    }
    return Array.from(base).sort((a, b) => a - b);
  }, [watchedDuration]);

  const startTimeOptions = useMemo(() => {
    if (
      watchedStartTime &&
      isValidTimeHHmm(watchedStartTime) &&
      !START_TIME_OPTIONS.includes(watchedStartTime)
    ) {
      return [...START_TIME_OPTIONS, watchedStartTime].sort();
    }
    return START_TIME_OPTIONS;
  }, [watchedStartTime]);

  const computedRange = useMemo(() => {
    if (
      !isValidLocalDate(watchedDate) ||
      !isValidTimeHHmm(watchedStartTime) ||
      !Number.isFinite(watchedDuration) ||
      watchedDuration < 15
    ) {
      return null;
    }
    const startsAt = localDateTimeToUtcIso(watchedDate, watchedStartTime);
    const endsAt = addMinutesToUtcIso(startsAt, watchedDuration);
    return { startsAt, endsAt };
  }, [watchedDate, watchedStartTime, watchedDuration]);

  const liveConflict = useMemo(() => {
    if (!computedRange || !watchedDentistId || !watchedChairId) {
      return null;
    }
    return findScheduleConflict(
      {
        clinic_id: clinicId,
        dentist_id: watchedDentistId,
        chair_id: watchedChairId,
        starts_at: computedRange.startsAt,
        ends_at: computedRange.endsAt,
        excludeAppointmentId: isReschedule && appointment ? appointment.id : undefined,
      },
      existingAppointments,
      {
        chairTurnoverById,
        blocks: scheduleBlocks,
      },
    );
  }, [
    computedRange,
    watchedDentistId,
    watchedChairId,
    clinicId,
    isReschedule,
    appointment,
    existingAppointments,
    chairTurnoverById,
    scheduleBlocks,
  ]);

  const activePatients = useMemo(
    () => patients.filter((p) => p.active || p.id === appointment?.patient_id),
    [patients, appointment?.patient_id],
  );

  const onSubmit = async (values: AppointmentFormValues) => {
    setServerError(null);
    const startsAt = localDateTimeToUtcIso(values.date, values.start_time);
    const endsAt = addMinutesToUtcIso(startsAt, Number(values.duration_min));

    try {
      const saved =
        isReschedule && appointment
          ? await rescheduleMutation.mutateAsync({
              id: appointment.id,
              input: {
                dentist_id: values.dentist_id,
                chair_id: values.chair_id,
                starts_at: startsAt,
                ends_at: endsAt,
                reason: values.reason,
                notes: values.notes,
              },
            })
          : await createMutation.mutateAsync({
              patient_id: values.patient_id,
              dentist_id: values.dentist_id,
              chair_id: values.chair_id,
              starts_at: startsAt,
              ends_at: endsAt,
              reason: values.reason,
              notes: values.notes,
            });

      toast.success(isReschedule ? "Agendamento remarcado." : "Agendamento criado.");
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Erro ao salvar agendamento.");
    }
  };

  const isPending = createMutation.isPending || rescheduleMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-lg overflow-y-auto"
        onCloseAutoFocus={(event) => {
          const target = returnFocusRef.current;
          returnFocusRef.current = null;
          if (target && target.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{isReschedule ? "Remarcar agendamento" : "Novo agendamento"}</DialogTitle>
          <DialogDescription>
            {isReschedule
              ? "Altere data, horário, duração, dentista ou cadeira sem conflito."
              : "Selecione paciente, dentista, cadeira e intervalo desejado."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="apt-patient">Paciente *</Label>
            <Controller
              control={control}
              name="patient_id"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={isReschedule}>
                  <SelectTrigger id="apt-patient">
                    <SelectValue placeholder="Selecione um paciente" />
                  </SelectTrigger>
                  <SelectContent>
                    {activePatients.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.patient_id && (
              <p className="text-xs text-destructive">{errors.patient_id.message}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="apt-dentist">Dentista *</Label>
              <Controller
                control={control}
                name="dentist_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={!canManageAll}
                  >
                    <SelectTrigger id="apt-dentist">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {dentists.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.full_name} {d.cro ? `(${d.cro})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.dentist_id && (
                <p className="text-xs text-destructive">{errors.dentist_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-chair">Cadeira *</Label>
              <Controller
                control={control}
                name="chair_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="apt-chair">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {chairs.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                          {c.turnover_minutes ? ` (+${c.turnover_minutes}m hig.)` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.chair_id && (
                <p className="text-xs text-destructive">{errors.chair_id.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="apt-date">Data *</Label>
              <Input id="apt-date" type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-start-time">Início *</Label>
              <Controller
                control={control}
                name="start_time"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="apt-start-time">
                      <SelectValue placeholder="Horário" />
                    </SelectTrigger>
                    <SelectContent>
                      {startTimeOptions.map((time) => (
                        <SelectItem key={time} value={time}>
                          {time}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.start_time && (
                <p className="text-xs text-destructive">{errors.start_time.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-duration">Duração *</Label>
              <Controller
                control={control}
                name="duration_min"
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(val) => field.onChange(Number(val))}
                  >
                    <SelectTrigger id="apt-duration">
                      <SelectValue placeholder="Duração" />
                    </SelectTrigger>
                    <SelectContent>
                      {durationOptions.map((min) => (
                        <SelectItem key={min} value={String(min)}>
                          {min} min
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.duration_min && (
                <p className="text-xs text-destructive">{errors.duration_min.message}</p>
              )}
            </div>
          </div>

          {computedRange && (
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Intervalo reservado:{" "}
                <strong className="text-text-strong">
                  {formatIsoTimeBR(computedRange.startsAt)} –{" "}
                  {formatIsoTimeBR(computedRange.endsAt)}
                </strong>
                {selectedChairTurnover > 0
                  ? ` (+${selectedChairTurnover} min higienização da cadeira)`
                  : ""}
              </span>
            </div>
          )}

          {liveConflict?.hasConflict && (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription>{liveConflict.message}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="apt-reason">Motivo administrativo (opcional)</Label>
            <Input
              id="apt-reason"
              placeholder="Ex.: Avaliação, retorno, manutenção..."
              {...register("reason")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="apt-notes">Observações da agenda (opcional)</Label>
            <Textarea
              id="apt-notes"
              rows={2}
              placeholder="Notas logísticas internas (não enviadas no WhatsApp)."
              {...register("notes")}
            />
          </div>

          {serverError && (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || Boolean(liveConflict?.hasConflict)}>
              {isPending ? "Salvando..." : isReschedule ? "Salvar remarcação" : "Criar agendamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
