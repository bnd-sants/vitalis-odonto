import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarSearch, Clock, Sparkles } from "lucide-react";
import type { Chair, ID, LocalDate, User } from "@/shared/types/domain";
import { formatLocalDateBR, isValidLocalDate } from "@/shared/lib/date";
import { hasPermission } from "@/features/auth";
import {
  findNextAvailableSlots,
  type AvailableSlotSuggestion,
} from "@/features/schedule/lib/schedule-rules";
import {
  DURATION_OPTIONS,
  addDaysToLocalDate,
  formatLocalDateShortWeekdayBR,
} from "@/features/schedule/lib/schedule-time";
import {
  useAppointmentsQuery,
  useScheduleBlocksQuery,
} from "@/features/schedule/hooks/use-schedule";
import type { AppointmentSlotPrefill } from "@/features/schedule/schemas/appointment.schema";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FindSlotDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDate: LocalDate;
  todayDate: LocalDate;
  now: Date;
  clinicId: ID;
  dentists: User[];
  chairs: Chair[];
  currentUser: User;
  onSelectSlot: (prefill: AppointmentSlotPrefill) => void;
}

export function FindSlotDialog({
  open,
  onOpenChange,
  initialDate,
  todayDate,
  now,
  clinicId,
  dentists,
  chairs,
  currentUser,
  onSelectSlot,
}: FindSlotDialogProps) {
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const suppressReturnFocusRef = useRef(false);
  const prevOpenRef = useRef(false);

  useLayoutEffect(() => {
    if (open && !prevOpenRef.current && typeof document !== "undefined") {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      suppressReturnFocusRef.current = false;
    }
    prevOpenRef.current = open;
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-xl overflow-y-auto"
        onCloseAutoFocus={(event) => {
          const target = returnFocusRef.current;
          const suppress = suppressReturnFocusRef.current;
          returnFocusRef.current = null;
          suppressReturnFocusRef.current = false;
          if (!suppress && target && target.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        {open ? (
          <FindSlotDialogBody
            initialDate={initialDate}
            todayDate={todayDate}
            now={now}
            clinicId={clinicId}
            dentists={dentists}
            chairs={chairs}
            currentUser={currentUser}
            onClose={() => onOpenChange(false)}
            onPick={(prefill) => {
              suppressReturnFocusRef.current = true;
              onOpenChange(false);
              onSelectSlot(prefill);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

interface FindSlotDialogBodyProps {
  initialDate: LocalDate;
  todayDate: LocalDate;
  now: Date;
  clinicId: ID;
  dentists: User[];
  chairs: Chair[];
  currentUser: User;
  onClose: () => void;
  onPick: (prefill: AppointmentSlotPrefill) => void;
}

function FindSlotDialogBody({
  initialDate,
  todayDate,
  now,
  clinicId,
  dentists,
  chairs,
  currentUser,
  onClose,
  onPick,
}: FindSlotDialogBodyProps) {
  const canManageAll = hasPermission(currentUser, "schedule:manage_all");
  const initialDentist =
    !canManageAll && currentUser.roles.includes("dentista") ? currentUser.id : "all";

  const [fromDate, setFromDate] = useState<LocalDate>(initialDate);
  const [durationMin, setDurationMin] = useState<number>(30);
  const [dentistId, setDentistId] = useState<string>(initialDentist);
  const [chairId, setChairId] = useState<string>("all");

  const safeFromDate = isValidLocalDate(fromDate) ? fromDate : todayDate;
  const searchToDate = useMemo(() => addDaysToLocalDate(safeFromDate, 13), [safeFromDate]);

  const { data: appointments = [], isLoading: isLoadingAppts } = useAppointmentsQuery({
    fromDate: safeFromDate,
    toDate: searchToDate,
  });
  const { data: blocks = [], isLoading: isLoadingBlocks } = useScheduleBlocksQuery({
    fromDate: safeFromDate,
    toDate: searchToDate,
  });

  const dentistsById = useMemo(() => new Map<ID, User>(dentists.map((d) => [d.id, d])), [dentists]);
  const chairsById = useMemo(() => new Map<ID, Chair>(chairs.map((c) => [c.id, c])), [chairs]);

  const suggestions: AvailableSlotSuggestion[] = useMemo(() => {
    if (!isValidLocalDate(fromDate)) return [];
    return findNextAvailableSlots({
      clinicId,
      fromDate: safeFromDate,
      minStartAt: safeFromDate === todayDate ? now.toISOString() : undefined,
      durationMin,
      dentists,
      chairs,
      appointments,
      blocks,
      dentistId: dentistId === "all" ? undefined : dentistId,
      chairId: chairId === "all" ? undefined : chairId,
      maxResults: 5,
      searchDays: 14,
    });
  }, [
    clinicId,
    fromDate,
    safeFromDate,
    todayDate,
    now,
    durationMin,
    dentists,
    chairs,
    appointments,
    blocks,
    dentistId,
    chairId,
  ]);

  const isLoading = isLoadingAppts || isLoadingBlocks;

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CalendarSearch className="h-4 w-4 text-primary" aria-hidden="true" />
          Encontrar próximo horário livre
        </DialogTitle>
        <DialogDescription>
          Sugere até 5 horários disponíveis respeitando consultas ocupantes, bloqueios ativos e
          tempo de higienização das cadeiras.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="find-slot-date">A partir de</Label>
          <Input
            id="find-slot-date"
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value as LocalDate)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="find-slot-duration">Duração desejada</Label>
          <Select value={String(durationMin)} onValueChange={(v) => setDurationMin(Number(v))}>
            <SelectTrigger id="find-slot-duration">
              <SelectValue placeholder="Duração" />
            </SelectTrigger>
            <SelectContent>
              {DURATION_OPTIONS.map((min) => (
                <SelectItem key={min} value={String(min)}>
                  {min} min
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="find-slot-dentist">Dentista</Label>
          <Select value={dentistId} onValueChange={setDentistId} disabled={!canManageAll}>
            <SelectTrigger id="find-slot-dentist">
              <SelectValue placeholder="Dentista" />
            </SelectTrigger>
            <SelectContent>
              {canManageAll && <SelectItem value="all">Qualquer dentista</SelectItem>}
              {dentists.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="find-slot-chair">Cadeira</Label>
          <Select value={chairId} onValueChange={setChairId}>
            <SelectTrigger id="find-slot-chair">
              <SelectValue placeholder="Cadeira" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Qualquer cadeira</SelectItem>
              {chairs.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                  {c.turnover_minutes ? ` (+${c.turnover_minutes}m hig.)` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2" aria-live="polite">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Sugestões disponíveis ({suggestions.length})
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
            Calculando próximos horários livres...
          </div>
        ) : suggestions.length === 0 ? (
          <div className="rounded-lg border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
            Nenhum horário livre encontrado nos próximos 14 dias para os filtros selecionados.
          </div>
        ) : (
          <ul className="space-y-2">
            {suggestions.map((slot) => {
              const dentist = dentistsById.get(slot.dentistId);
              const chair = chairsById.get(slot.chairId);
              const { weekday } = formatLocalDateShortWeekdayBR(slot.date);
              const turnover = chair?.turnover_minutes ?? 0;

              return (
                <li key={`${slot.date}-${slot.startTime}-${slot.dentistId}-${slot.chairId}`}>
                  <button
                    type="button"
                    onClick={() =>
                      onPick({
                        date: slot.date,
                        startTime: slot.startTime,
                        dentistId: slot.dentistId,
                        chairId: slot.chairId,
                        durationMin,
                      })
                    }
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-primary hover:bg-primary-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text-strong">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span>
                          {formatLocalDateBR(slot.date)} ({weekday}) · {slot.startTime}–
                          {slot.endTime}
                        </span>
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {dentist?.full_name ?? "Dentista"} · {chair?.name ?? "Cadeira"}
                        {turnover > 0 ? (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 text-sky-700">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />+{turnover}m hig.
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-800">
                      Selecionar
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </DialogFooter>
    </>
  );
}
