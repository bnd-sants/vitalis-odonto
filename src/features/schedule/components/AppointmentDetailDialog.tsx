import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  Play,
  Stethoscope,
  UserCheck,
  UserX,
  Ban,
} from "lucide-react";
import { toast } from "sonner";
import type { Appointment, AppointmentStatus, Chair, Patient, User } from "@/shared/types/domain";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { canManageAppointment } from "@/features/auth";
import {
  canRecordArrival,
  canRescheduleAppointment,
  canTransitionAppointmentStatus,
} from "@/features/schedule/lib/schedule-rules";
import {
  formatIsoDateBR,
  formatIsoTimeBR,
  getDurationMinutes,
} from "@/features/schedule/lib/schedule-time";
import {
  useRecordArrivalMutation,
  useTransitionAppointmentStatusMutation,
} from "@/features/schedule/hooks/use-schedule";
import { StatusPill } from "@/shared/components/StatusPill";
import { ConfirmDialog } from "@/shared/components/ConfirmDialog";
import { WhatsAppConfirmButton } from "@/features/schedule/components/WhatsAppConfirmButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface AppointmentDetailDialogProps {
  appointment: Appointment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient?: Patient | null;
  dentist?: User | null;
  chair?: Chair | null;
  clinicName: string;
  currentUser: User;
  onUpdated: (updated: Appointment) => void;
  onRequestReschedule: (appointment: Appointment) => void;
}

export function AppointmentDetailDialog({
  appointment,
  open,
  onOpenChange,
  patient,
  dentist,
  chair,
  clinicName,
  currentUser,
  onUpdated,
  onRequestReschedule,
}: AppointmentDetailDialogProps) {
  const transitionMutation = useTransitionAppointmentStatusMutation();
  const arrivalMutation = useRecordArrivalMutation();
  const [confirmAction, setConfirmAction] = useState<"cancelado" | "faltou" | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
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

  useEffect(() => {
    setStatusError(null);
  }, [open, appointment?.id, appointment?.status]);

  if (!appointment) {
    return null;
  }

  const canManage = canManageAppointment(currentUser, appointment.dentist_id);
  const durationMin = getDurationMinutes(appointment.starts_at, appointment.ends_at);
  const operationalPhone = patient ? getOperationalPhone(patient) : null;

  const handleTransition = async (nextStatus: AppointmentStatus, successMsg: string) => {
    setStatusError(null);
    try {
      const updated = await transitionMutation.mutateAsync({ id: appointment.id, nextStatus });
      onUpdated(updated);
      toast.success(successMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível alterar o status.";
      setStatusError(msg);
      toast.error(msg);
    }
  };

  const handleArrival = async () => {
    setStatusError(null);
    try {
      const updated = await arrivalMutation.mutateAsync(appointment.id);
      onUpdated(updated);
      toast.success("Chegada registrada na recepção.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao registrar chegada.";
      setStatusError(msg);
      toast.error(msg);
    }
  };

  const isBusy = transitionMutation.isPending || arrivalMutation.isPending;

  return (
    <>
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
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2.5">
              <span>{patient?.full_name ?? "Paciente"}</span>
              <StatusPill status={appointment.status} />
            </DialogTitle>
            <DialogDescription>
              {formatIsoDateBR(appointment.starts_at)} · {formatIsoTimeBR(appointment.starts_at)}–
              {formatIsoTimeBR(appointment.ends_at)} ({durationMin} min)
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-text-strong">
                <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {dentist?.full_name ?? "Dentista"}
                  {dentist?.cro ? ` (${dentist.cro})` : ""}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                {chair?.name ?? "Cadeira"}
              </span>
            </div>

            {operationalPhone && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  Contato operacional:{" "}
                  <strong className="text-text-strong">{formatPhoneBR(operationalPhone)}</strong>
                  {patient?.guardian ? ` (Resp.: ${patient.guardian.full_name})` : ""}
                </span>
              </div>
            )}

            {appointment.arrived_at && (
              <div className="flex items-center gap-2 text-xs font-medium text-success-700">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Chegada registrada às {formatIsoTimeBR(appointment.arrived_at)}</span>
              </div>
            )}

            {appointment.reason && (
              <div>
                <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Motivo (interno)
                </span>
                <p className="text-text-strong">{appointment.reason}</p>
              </div>
            )}

            {appointment.notes && (
              <div>
                <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Observações (interno)
                </span>
                <p className="text-text-strong">{appointment.notes}</p>
              </div>
            )}

            {patient && (
              <div className="pt-1">
                <Button asChild variant="link" size="sm" className="h-auto p-0 text-primary">
                  <Link to={`/pacientes/${patient.id}`} onClick={() => onOpenChange(false)}>
                    Abrir ficha do paciente
                    <ExternalLink className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            )}
          </div>

          {(appointment.status === "agendado" || appointment.status === "confirmado") && (
            <div className="rounded-lg border border-border bg-surface p-3">
              <WhatsAppConfirmButton
                appointment={appointment}
                patient={patient}
                dentistName={dentist?.full_name ?? "dentista"}
                clinicName={clinicName}
                disabled={!canManage}
                onLogged={onUpdated}
              />
            </div>
          )}

          {!canManage && (
            <p className="text-xs text-muted-foreground">
              Somente visualização: dentistas gerenciam apenas os próprios atendimentos.
            </p>
          )}

          {statusError && (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription>{statusError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="flex-wrap gap-2 sm:justify-start">
            {canManage && canTransitionAppointmentStatus(appointment.status, "confirmado") && (
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                onClick={() => handleTransition("confirmado", "Agendamento confirmado.")}
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Confirmar
              </Button>
            )}

            {canManage && canRecordArrival(appointment) && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isBusy}
                onClick={handleArrival}
              >
                <UserCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Registrar chegada
              </Button>
            )}

            {canManage && canTransitionAppointmentStatus(appointment.status, "em_atendimento") && (
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                onClick={() => handleTransition("em_atendimento", "Atendimento iniciado.")}
              >
                <Play className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Iniciar atendimento
              </Button>
            )}

            {canManage && canTransitionAppointmentStatus(appointment.status, "concluido") && (
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                onClick={() => handleTransition("concluido", "Atendimento concluído.")}
              >
                <Clock className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Concluir
              </Button>
            )}

            {canManage && canRescheduleAppointment(appointment.status) && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => {
                  suppressReturnFocusRef.current = true;
                  onOpenChange(false);
                  onRequestReschedule(appointment);
                }}
              >
                <CalendarClock className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Remarcar
              </Button>
            )}

            {canManage && canTransitionAppointmentStatus(appointment.status, "faltou") && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => setConfirmAction("faltou")}
              >
                <UserX className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Faltou
              </Button>
            )}

            {canManage && canTransitionAppointmentStatus(appointment.status, "cancelado") && (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={isBusy}
                onClick={() => setConfirmAction("cancelado")}
              >
                <Ban className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Cancelar
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setConfirmAction(null);
        }}
        title={
          confirmAction === "cancelado" ? "Cancelar agendamento?" : "Registrar falta do paciente?"
        }
        description={
          confirmAction === "cancelado"
            ? "O agendamento será marcado como cancelado, preservando todo o histórico e liberando o horário para novos encaixes."
            : "O agendamento será marcado como falta, preservando o histórico e liberando o horário."
        }
        confirmLabel={confirmAction === "cancelado" ? "Confirmar cancelamento" : "Confirmar falta"}
        destructive={confirmAction === "cancelado"}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (action === "cancelado") {
            void handleTransition("cancelado", "Agendamento cancelado (histórico preservado).");
          } else if (action === "faltou") {
            void handleTransition("faltou", "Falta registrada (histórico preservado).");
          }
        }}
      />
    </>
  );
}
