import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { ArrowLeft, Pencil, Phone } from "lucide-react";
import { calculateAgeYears, formatLocalDateBR, isMinor } from "@/shared/lib/date";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { cn } from "@/lib/utils";
import { StatusPill } from "@/shared/components/StatusPill";
import { hasPermission, useSessionQuery } from "@/features/auth";
import { CriticalAlertsBar, usePatientAlertSummaryQuery } from "@/features/clinical";
import { PatientTagBadge, usePatientQuery } from "@/features/patients";
import { Button } from "@/components/ui/button";

export function PatientLayout() {
  const { patientId } = useParams<{ patientId: string }>();
  const { data: session } = useSessionQuery();
  const { data: patient, isLoading, isError } = usePatientQuery(patientId);
  const { data: alertSummary, isLoading: loadingAlerts } = usePatientAlertSummaryQuery(patient?.id);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
        Carregando ficha do paciente...
      </div>
    );
  }

  if (isError || !patient) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-border bg-surface p-8 text-center">
        <h2 className="font-display text-lg font-semibold text-text-strong">
          Paciente não encontrado
        </h2>
        <p className="text-sm text-muted-foreground">
          O paciente informado não existe ou não pertence à clínica atual.
        </p>
        <Button asChild variant="outline">
          <Link to="/pacientes">Voltar para Pacientes</Link>
        </Button>
      </div>
    );
  }

  const age = calculateAgeYears(patient.birth_date);
  const minor = isMinor(patient.birth_date);
  const operationalPhone = getOperationalPhone(patient);
  const canClinical = hasPermission(session?.user, "clinical:access");
  const canPlans = hasPermission(session?.user, "plans:read");
  const canDocuments = hasPermission(session?.user, "documents:read");

  const tabs = [
    { to: "dados", label: "Dados Cadastrais", visible: true },
    { to: "prontuario", label: "Prontuário & Anamnese", visible: canClinical },
    { to: "odontograma", label: "Odontograma", visible: canClinical },
    { to: "imagens", label: "Exames & Imagens", visible: canClinical },
    { to: "planos", label: "Planos & Orçamentos", visible: canPlans },
    { to: "documentos", label: "Documentos", visible: canDocuments },
  ].filter((tab) => tab.visible);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/pacientes">
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Todos os pacientes
          </Link>
        </Button>
      </div>

      <section className="rounded-xl border border-border bg-surface p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-semibold text-text-strong">
                {patient.full_name}
              </h1>
              <StatusPill status={patient.active ? "ativo" : "inativo"} />
              {minor && (
                <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-800">
                  Menor de idade
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>
                Nasc.: {formatLocalDateBR(patient.birth_date)} ({age} anos)
              </span>
              {patient.cpf && <span>CPF: {formatCPF(patient.cpf)}</span>}
              <span className="inline-flex items-center gap-1 text-text-strong">
                <Phone className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {formatPhoneBR(operationalPhone)}
                {patient.guardian && (
                  <span className="text-xs text-muted-foreground">
                    (Resp.: {patient.guardian.full_name})
                  </span>
                )}
              </span>
            </div>

            {patient.tags && patient.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Etiquetas operacionais">
                {patient.tags.map((tag) => (
                  <PatientTagBadge key={tag} tag={tag} />
                ))}
              </div>
            )}
          </div>

          <Button asChild variant="outline" size="sm">
            <Link to={`/pacientes/${patient.id}/editar`}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Editar cadastro
            </Link>
          </Button>
        </div>

        <CriticalAlertsBar alertSummary={alertSummary} isLoading={loadingAlerts} className="mt-4" />

        <nav
          className="mt-4 flex flex-wrap gap-1 border-t border-border pt-3"
          aria-label="Seções do paciente"
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-text-strong",
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </section>

      <Outlet context={{ patient, alertSummary }} />
    </div>
  );
}
