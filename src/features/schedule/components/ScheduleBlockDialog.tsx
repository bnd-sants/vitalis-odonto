import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CalendarOff } from "lucide-react";
import { toast } from "sonner";
import type {
  Chair,
  LocalDate,
  ScheduleBlock,
  ScheduleBlockRecurrence,
  ScheduleBlockTone,
  User,
} from "@/shared/types/domain";
import { hasPermission } from "@/features/auth";
import { START_TIME_OPTIONS, localDateTimeToUtcIso } from "@/features/schedule/lib/schedule-time";
import {
  SCHEDULE_BLOCK_RECURRENCE_LABELS,
  SCHEDULE_BLOCK_TONE_LABELS,
  defaultScheduleBlockFormValues,
  scheduleBlockFormSchema,
  type ScheduleBlockFormValues,
} from "@/features/schedule/schemas/schedule-block.schema";
import { useCreateScheduleBlockMutation } from "@/features/schedule/hooks/use-schedule";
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

const RECURRENCE_OPTIONS: readonly ScheduleBlockRecurrence[] = ["none", "daily", "weekly"];
const TONE_OPTIONS: readonly ScheduleBlockTone[] = ["slate", "amber", "blue", "rose", "emerald"];

interface ScheduleBlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate: LocalDate;
  dentists: User[];
  chairs: Chair[];
  currentUser: User;
  onCreated?: (block: ScheduleBlock) => void;
}

export function ScheduleBlockDialog({
  open,
  onOpenChange,
  defaultDate,
  dentists,
  chairs,
  currentUser,
  onCreated,
}: ScheduleBlockDialogProps) {
  const createBlockMutation = useCreateScheduleBlockMutation();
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
  const defaultDentistScope =
    !canManageAll && currentUser.roles.includes("dentista") ? currentUser.id : "all";

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ScheduleBlockFormValues>({
    resolver: zodResolver(scheduleBlockFormSchema),
    defaultValues: defaultScheduleBlockFormValues(defaultDate, defaultDentistScope),
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset(defaultScheduleBlockFormValues(defaultDate, defaultDentistScope));
  }, [open, defaultDate, defaultDentistScope, reset]);

  const watchedRecurrence = watch("recurrence");

  const onSubmit = async (values: ScheduleBlockFormValues) => {
    setServerError(null);
    const startsAt = localDateTimeToUtcIso(values.date, values.start_time);
    const endsAt = localDateTimeToUtcIso(values.date, values.end_time);

    try {
      const created = await createBlockMutation.mutateAsync({
        title: values.title,
        dentist_id: values.dentist_id === "all" ? undefined : values.dentist_id,
        chair_id: values.chair_id === "all" ? undefined : values.chair_id,
        starts_at: startsAt,
        ends_at: endsAt,
        recurrence: values.recurrence,
        recurrence_until:
          values.recurrence !== "none" && values.recurrence_until.trim().length > 0
            ? values.recurrence_until.trim()
            : undefined,
        color_tone: values.color_tone,
        notes: values.notes,
      });

      toast.success("Bloqueio de horário criado.");
      onCreated?.(created);
      onOpenChange(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Não foi possível criar o bloqueio.");
    }
  };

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
          <DialogTitle className="flex items-center gap-2">
            <CalendarOff className="h-4 w-4 text-primary" aria-hidden="true" />
            Novo bloqueio de horário
          </DialogTitle>
          <DialogDescription>
            Reserve intervalos para almoço, reunião, manutenção ou indisponibilidade. Deixe dentista
            e cadeira em &quot;Todos&quot; para bloquear a clínica inteira.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="blk-title">Título do bloqueio *</Label>
            <Input
              id="blk-title"
              placeholder="Ex.: Almoço da equipe, Reunião clínica, Manutenção"
              {...register("title")}
            />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="blk-date">Data *</Label>
              <Input id="blk-date" type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="blk-start-time">Início *</Label>
              <Controller
                control={control}
                name="start_time"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="blk-start-time">
                      <SelectValue placeholder="Início" />
                    </SelectTrigger>
                    <SelectContent>
                      {START_TIME_OPTIONS.map((time) => (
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
              <Label htmlFor="blk-end-time">Término *</Label>
              <Controller
                control={control}
                name="end_time"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="blk-end-time">
                      <SelectValue placeholder="Término" />
                    </SelectTrigger>
                    <SelectContent>
                      {START_TIME_OPTIONS.map((time) => (
                        <SelectItem key={time} value={time}>
                          {time}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.end_time && (
                <p className="text-xs text-destructive">{errors.end_time.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="blk-dentist">Dentista</Label>
              <Controller
                control={control}
                name="dentist_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={!canManageAll}
                  >
                    <SelectTrigger id="blk-dentist">
                      <SelectValue placeholder="Escopo de dentista" />
                    </SelectTrigger>
                    <SelectContent>
                      {canManageAll && <SelectItem value="all">Todos (clínica inteira)</SelectItem>}
                      {dentists.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="blk-chair">Cadeira</Label>
              <Controller
                control={control}
                name="chair_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="blk-chair">
                      <SelectValue placeholder="Escopo de cadeira" />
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
                )}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="blk-recurrence">Recorrência</Label>
              <Controller
                control={control}
                name="recurrence"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="blk-recurrence">
                      <SelectValue placeholder="Recorrência" />
                    </SelectTrigger>
                    <SelectContent>
                      {RECURRENCE_OPTIONS.map((rec) => (
                        <SelectItem key={rec} value={rec}>
                          {SCHEDULE_BLOCK_RECURRENCE_LABELS[rec]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="blk-tone">Cor do destaque</Label>
              <Controller
                control={control}
                name="color_tone"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="blk-tone">
                      <SelectValue placeholder="Cor" />
                    </SelectTrigger>
                    <SelectContent>
                      {TONE_OPTIONS.map((tone) => (
                        <SelectItem key={tone} value={tone}>
                          {SCHEDULE_BLOCK_TONE_LABELS[tone]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          {watchedRecurrence !== "none" && (
            <div className="space-y-1.5">
              <Label htmlFor="blk-until">Repetir até (opcional)</Label>
              <Input id="blk-until" type="date" {...register("recurrence_until")} />
              {errors.recurrence_until && (
                <p className="text-xs text-destructive">{errors.recurrence_until.message}</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="blk-notes">Observações (opcional)</Label>
            <Textarea
              id="blk-notes"
              rows={2}
              placeholder="Detalhes operacionais do bloqueio..."
              {...register("notes")}
            />
            {errors.notes && <p className="text-xs text-destructive">{errors.notes.message}</p>}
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
              disabled={createBlockMutation.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={createBlockMutation.isPending}>
              {createBlockMutation.isPending ? "Salvando..." : "Salvar bloqueio"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
