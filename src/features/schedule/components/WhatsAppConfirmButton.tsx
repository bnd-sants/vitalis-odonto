import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import type { Appointment, Patient } from "@/shared/types/domain";
import { formatPhoneBR } from "@/shared/lib/phone";
import { formatIsoTimeBR } from "@/features/schedule/lib/schedule-time";
import { buildWhatsAppConfirmationUrl } from "@/features/schedule/lib/whatsapp";
import { useMarkWhatsAppClickedMutation } from "@/features/schedule/hooks/use-schedule";
import { Button } from "@/components/ui/button";

interface WhatsAppConfirmButtonProps {
  appointment: Appointment;
  patient?: Patient | null;
  dentistName: string;
  clinicName: string;
  disabled?: boolean;
  compact?: boolean;
  onLogged?: (updated: Appointment) => void;
}

export function WhatsAppConfirmButton({
  appointment,
  patient,
  dentistName,
  clinicName,
  disabled = false,
  compact = false,
  onLogged,
}: WhatsAppConfirmButtonProps) {
  const markClickedMutation = useMarkWhatsAppClickedMutation();

  if (!patient) {
    return null;
  }

  let built: ReturnType<typeof buildWhatsAppConfirmationUrl> | null = null;
  try {
    built = buildWhatsAppConfirmationUrl({
      patient,
      clinicName,
      dentistName,
      startsAt: appointment.starts_at,
    });
  } catch {
    built = null;
  }

  if (!built) {
    return (
      <Button type="button" variant="outline" size="sm" disabled>
        <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
        Telefone inválido para WhatsApp
      </Button>
    );
  }

  const handleOpenWhatsApp = async () => {
    if (!built) return;
    window.open(built.url, "_blank", "noopener,noreferrer");

    try {
      const updated = await markClickedMutation.mutateAsync(appointment.id);
      onLogged?.(updated);
      toast.info("WhatsApp aberto em nova aba", {
        description: "O envio e a confirmação permanecem manuais.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível registrar o clique.");
    }
  };

  const targetHint = built.recipient.isGuardian
    ? `Resp.: ${built.recipient.recipientName} · ${formatPhoneBR(built.recipient.phoneE164)}`
    : formatPhoneBR(built.recipient.phoneE164);

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="outline"
        size={compact ? "sm" : "default"}
        onClick={handleOpenWhatsApp}
        disabled={disabled || markClickedMutation.isPending}
        className="border-success/40 text-success-700 hover:bg-success-50 hover:text-success-700"
      >
        <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {built.recipient.isGuardian ? "WhatsApp (Responsável)" : "Confirmar via WhatsApp"}
      </Button>
      {!compact && (
        <span className="text-[11px] text-muted-foreground">
          Destino: {targetHint}
          {appointment.whatsapp_clicked_at
            ? ` · Aberto às ${formatIsoTimeBR(appointment.whatsapp_clicked_at)} (manual)`
            : " · Abrir link não confirma sozinho"}
        </span>
      )}
    </div>
  );
}
