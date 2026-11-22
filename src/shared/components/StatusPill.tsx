import type { ComponentType } from "react";
import {
  CheckCircle2,
  Clock,
  CircleDot,
  Ban,
  AlertTriangle,
  FileEdit,
  PauseCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  AppointmentStatus,
  TransactionStatus,
  TreatmentItemStatus,
  TreatmentPlanStatus,
} from "@/shared/types/domain";

export type OdontoStatus =
  | AppointmentStatus
  | TreatmentPlanStatus
  | TreatmentItemStatus
  | TransactionStatus
  | "ativo"
  | "inativo";

interface StatusConfig {
  label: string;
  className: string;
  Icon: ComponentType<{ className?: string }>;
}

const STATUS_MAP: Record<OdontoStatus, StatusConfig> = {
  agendado: {
    label: "Agendado",
    className: "bg-primary-50 text-primary-800 border-primary-100",
    Icon: Clock,
  },
  confirmado: {
    label: "Confirmado",
    className: "bg-success-50 text-success-700 border-success/30",
    Icon: CheckCircle2,
  },
  em_atendimento: {
    label: "Em atendimento",
    className: "bg-primary text-primary-foreground border-primary",
    Icon: CircleDot,
  },
  concluido: {
    label: "Concluído",
    className: "bg-success-50 text-success-700 border-success/30",
    Icon: CheckCircle2,
  },
  faltou: {
    label: "Faltou",
    className: "bg-warning-50 text-warning-700 border-warning/30",
    Icon: AlertTriangle,
  },
  cancelado: {
    label: "Cancelado",
    className: "bg-destructive-50 text-destructive-700 border-destructive/30",
    Icon: Ban,
  },
  rascunho: {
    label: "Rascunho",
    className: "bg-muted text-muted-foreground border-border",
    Icon: FileEdit,
  },
  aprovado: {
    label: "Aprovado",
    className: "bg-primary-50 text-primary-800 border-primary-100",
    Icon: CheckCircle2,
  },
  em_execucao: {
    label: "Em execução",
    className: "bg-primary-50 text-primary-800 border-primary-100",
    Icon: CircleDot,
  },
  planejado: {
    label: "Planejado",
    className: "bg-muted text-muted-foreground border-border",
    Icon: Clock,
  },
  pendente: {
    label: "Pendente",
    className: "bg-warning-50 text-warning-700 border-warning/30",
    Icon: Clock,
  },
  pago: {
    label: "Pago",
    className: "bg-success-50 text-success-700 border-success/30",
    Icon: CheckCircle2,
  },
  ativo: {
    label: "Ativo",
    className: "bg-success-50 text-success-700 border-success/30",
    Icon: CheckCircle2,
  },
  inativo: {
    label: "Inativo",
    className: "bg-muted text-muted-foreground border-border",
    Icon: PauseCircle,
  },
};

export function StatusPill({ status, className }: { status: OdontoStatus; className?: string }) {
  const { label, className: badgeClass, Icon } = STATUS_MAP[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        badgeClass,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
