import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Baby,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Droplets,
  HeartPulse,
  HelpCircle,
  Pill,
} from "lucide-react";
import type { Anamnesis } from "@/shared/types/domain";
import { cn } from "@/lib/utils";
import {
  deriveClinicalAlerts,
  type ClinicalAlertCategory,
  type ClinicalAlertSeverity,
  type ClinicalAlertSummary,
} from "@/features/clinical/anamnesis/lib/alerts";
import { Button } from "@/components/ui/button";

interface CriticalAlertsBarProps {
  anamnesis?: Anamnesis | null;
  alertSummary?: ClinicalAlertSummary | null;
  isLoading?: boolean;
  className?: string;
}

function getAlertIcon(category: ClinicalAlertCategory) {
  switch (category) {
    case "allergy":
      return AlertOctagon;
    case "anticoagulants":
      return Droplets;
    case "pregnancy":
      return Baby;
    case "hypertension":
    case "diabetes":
      return HeartPulse;
    case "medication":
      return Pill;
  }
}

function getSeverityBadgeClass(severity: ClinicalAlertSeverity): string {
  switch (severity) {
    case "critical":
      return "border-destructive/40 bg-destructive-50 text-destructive-700";
    case "high":
      return "border-warning/40 bg-warning-50 text-warning-700";
    case "info":
      return "border-primary/30 bg-primary-50 text-primary-800";
  }
}

export function CriticalAlertsBar({
  anamnesis,
  alertSummary,
  isLoading = false,
  className,
}: CriticalAlertsBarProps) {
  const [expanded, setExpanded] = useState(false);

  if (isLoading) {
    return (
      <section
        aria-label="Alertas clínicos do paciente"
        className={cn(
          "sticky top-16 z-10 rounded-lg border border-border bg-surface px-4 py-2.5 text-xs text-muted-foreground shadow-xs",
          className,
        )}
      >
        Carregando alertas da anamnese vigente...
      </section>
    );
  }

  const summary = alertSummary ?? deriveClinicalAlerts(anamnesis);
  const hasCritical = summary.criticalAlerts.some(
    (a) => a.severity === "critical" || a.severity === "high",
  );
  const hasExpandableDetails =
    summary.criticalAlerts.length > 0 || summary.unknownConditions.length > 0;

  return (
    <section
      aria-label="Alertas clínicos do paciente"
      className={cn(
        "sticky top-16 z-10 rounded-lg border px-4 py-3 shadow-xs backdrop-blur-sm",
        hasCritical
          ? "border-destructive/40 bg-destructive-50/95 text-destructive-700"
          : summary.hasPendingCompletion
            ? "border-warning/40 bg-warning-50/95 text-warning-700"
            : "border-success/30 bg-success-50/95 text-success-700",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!summary.hasAnamnesis ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              Pendência clínica: anamnese ainda não registrada para este paciente.
            </span>
          ) : summary.criticalAlerts.length === 0 && !summary.hasPendingCompletion ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sem alertas críticos na anamnese vigente (v{summary.version}).
            </span>
          ) : (
            <>
              {summary.criticalAlerts.map((alert) => {
                const Icon = getAlertIcon(alert.category);
                return (
                  <span
                    key={alert.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                      getSeverityBadgeClass(alert.severity),
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{alert.label}</span>
                  </span>
                );
              })}

              {summary.unknownConditions.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-50 px-2.5 py-0.5 text-xs font-medium text-warning-700">
                  <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Não informado ({summary.unknownConditions.length}) — pendência de anamnese
                  </span>
                </span>
              )}
            </>
          )}
        </div>

        {hasExpandableDetails && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="h-7 px-2 text-xs font-semibold"
          >
            {expanded ? (
              <>
                Ocultar detalhes
                <ChevronUp className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                Ver detalhes (v{summary.version})
                <ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </Button>
        )}
      </div>

      {expanded && hasExpandableDetails && (
        <div className="mt-3 space-y-2 border-t border-current/15 pt-2.5 text-xs">
          {summary.criticalAlerts.map((alert) => (
            <div key={`${alert.id}-detail`}>
              <strong className="font-semibold">{alert.label}:</strong>{" "}
              <span>{alert.details.join(" · ")}</span>
            </div>
          ))}
          {summary.unknownConditions.length > 0 && (
            <div>
              <strong className="font-semibold">Campos marcados como “Não informado”:</strong>{" "}
              <span>{summary.unknownConditions.map((item) => item.label).join(", ")}.</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
