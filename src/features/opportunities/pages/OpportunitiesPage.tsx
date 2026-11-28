import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  FileSpreadsheet,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { getTodayLocalDate } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { EmptyState } from "@/shared/components/EmptyState";
import { useSessionQuery } from "@/features/auth";
import { usePatientsQuery } from "@/features/patients";
import { useAppointmentsQuery } from "@/features/schedule";
import {
  DEFAULT_STALE_DRAFT_DAYS,
  OPPORTUNITY_TYPE_LABELS,
  STALE_DRAFT_DAY_OPTIONS,
  buildOpportunityWhatsAppUrl,
  deriveOpportunities,
  filterOpportunities,
  getOpportunityActionLink,
  summarizeOpportunities,
  type OpportunityItem,
  type OpportunityType,
} from "@/features/opportunities/lib/opportunities-rules";
import { useClinicPlansQuery } from "@/features/opportunities/hooks/use-opportunities";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const TYPE_BADGE_CONFIG: Record<
  OpportunityType,
  {
    className: string;
    Icon: typeof FileSpreadsheet;
  }
> = {
  orcamento_aberto: {
    className: "border-primary-100 bg-primary-50 text-primary-800",
    Icon: FileSpreadsheet,
  },
  consulta_sem_remarcacao: {
    className: "border-destructive/30 bg-destructive-50 text-destructive-700",
    Icon: CalendarX2,
  },
  retorno_vencido: {
    className: "border-warning/30 bg-warning-50 text-warning-700",
    Icon: CalendarClock,
  },
};

function formatDaysPendingBadge(days: number): string {
  if (days <= 0) {
    return "Hoje";
  }
  if (days === 1) {
    return "Há 1 dia";
  }
  return `Há ${days} dias`;
}

export function OpportunitiesPage() {
  const { data: session } = useSessionQuery();
  const clinicName = session?.clinic.name ?? "Vitalis Odonto";

  const [selectedType, setSelectedType] = useState<OpportunityType | "all">("all");
  const [search, setSearch] = useState("");
  const [staleDraftDays, setStaleDraftDays] = useState<number>(DEFAULT_STALE_DRAFT_DAYS);

  const {
    data: patients = [],
    isLoading: loadingPatients,
    isError: patientsError,
    error: patientsErrorObj,
  } = usePatientsQuery({ includeInactive: false });
  const {
    data: appointments = [],
    isLoading: loadingAppointments,
    isError: appointmentsError,
    error: appointmentsErrorObj,
  } = useAppointmentsQuery();
  const { data: plans = [], isLoading: loadingPlans } = useClinicPlansQuery(staleDraftDays);

  const todayLocalDate = getTodayLocalDate();

  const allOpportunities = useMemo(
    () =>
      deriveOpportunities({
        patients,
        appointments,
        plans,
        todayLocalDate,
        staleDraftDays,
      }),
    [patients, appointments, plans, todayLocalDate, staleDraftDays],
  );

  const summary = useMemo(() => summarizeOpportunities(allOpportunities), [allOpportunities]);

  const filteredOpportunities = useMemo(
    () => filterOpportunities(allOpportunities, { type: selectedType, search }),
    [allOpportunities, selectedType, search],
  );

  const handleOpenWhatsApp = (opportunity: OpportunityItem) => {
    try {
      const url = buildOpportunityWhatsAppUrl(opportunity, opportunity.patient, clinicName);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Não foi possível abrir o link do WhatsApp.",
      );
    }
  };

  const isLoading = loadingPatients || loadingAppointments || loadingPlans;
  const isError = patientsError || appointmentsError;
  const errorMessage =
    patientsErrorObj instanceof Error
      ? patientsErrorObj.message
      : appointmentsErrorObj instanceof Error
        ? appointmentsErrorObj.message
        : "Erro ao carregar oportunidades da clínica.";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-strong">
            Central de Oportunidades
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Recupere orçamentos em aberto, faltas ou cancelamentos sem remarcação e retornos
            periódicos vencidos sem duplicar dados clínicos.
          </p>
        </div>
      </div>

      {/* KPIs por tipo */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          className={cn(
            "cursor-pointer border-border bg-surface shadow-xs transition-colors hover:border-primary/40",
            selectedType === "all" && "border-primary ring-1 ring-primary/20",
          )}
          onClick={() => setSelectedType("all")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Total acionável</p>
              <Target className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-semibold text-text-strong">
              {summary.total}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Oportunidades ativas na clínica</p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer border-border bg-surface shadow-xs transition-colors hover:border-primary/40",
            selectedType === "orcamento_aberto" && "border-primary ring-1 ring-primary/20",
          )}
          onClick={() => setSelectedType("orcamento_aberto")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Orçamentos em aberto</p>
              <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-semibold text-primary-700">
              {summary.orcamento_aberto}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Potencial: {formatCentsToBRL(summary.openBudgetTotalCents)}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer border-border bg-surface shadow-xs transition-colors hover:border-primary/40",
            selectedType === "consulta_sem_remarcacao" && "border-primary ring-1 ring-primary/20",
          )}
          onClick={() => setSelectedType("consulta_sem_remarcacao")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Faltas / Cancelamentos</p>
              <CalendarX2 className="h-4 w-4 text-destructive" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-semibold text-destructive-700">
              {summary.consulta_sem_remarcacao}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Sem novo horário agendado</p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "cursor-pointer border-border bg-surface shadow-xs transition-colors hover:border-primary/40",
            selectedType === "retorno_vencido" && "border-primary ring-1 ring-primary/20",
          )}
          onClick={() => setSelectedType("retorno_vencido")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Retornos vencidos</p>
              <CalendarClock className="h-4 w-4 text-warning" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-2xl font-semibold text-warning-700">
              {summary.retorno_vencido}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Revisão periódica pendente</p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] max-w-md flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por paciente, responsável ou telefone..."
              aria-label="Buscar oportunidades"
              className="pl-9"
            />
          </div>

          <Select
            value={selectedType}
            onValueChange={(value) => setSelectedType(value as OpportunityType | "all")}
          >
            <SelectTrigger
              aria-label="Filtrar por tipo de oportunidade"
              className="w-[220px] bg-background"
            >
              <SelectValue placeholder="Todos os tipos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos ({summary.total})</SelectItem>
              <SelectItem value="orcamento_aberto">
                Orçamento em aberto ({summary.orcamento_aberto})
              </SelectItem>
              <SelectItem value="consulta_sem_remarcacao">
                Falta / Cancelamento ({summary.consulta_sem_remarcacao})
              </SelectItem>
              <SelectItem value="retorno_vencido">
                Retorno vencido ({summary.retorno_vencido})
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={String(staleDraftDays)}
            onValueChange={(value) => setStaleDraftDays(Number(value))}
          >
            <SelectTrigger
              aria-label="Dias de inatividade do orçamento"
              className="w-[220px] bg-background"
            >
              <SelectValue placeholder="Inatividade do orçamento" />
            </SelectTrigger>
            <SelectContent>
              {STALE_DRAFT_DAY_OPTIONS.map((days) => (
                <SelectItem key={days} value={String(days)}>
                  Orçamento parado há {days}+ dias
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Lista / Cards */}
      {isLoading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          Carregando oportunidades...
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive-50 p-4 text-sm text-destructive-700">
          {errorMessage}
        </div>
      ) : filteredOpportunities.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Nenhuma oportunidade pendente"
          description={
            search.trim() || selectedType !== "all"
              ? "Nenhuma oportunidade corresponde aos filtros selecionados. Experimente limpar a busca ou alterar a categoria."
              : "Tudo em dia! Quando houver orçamentos em rascunho parados, faltas/cancelamentos sem remarcação ou retornos vencidos, eles aparecerão aqui."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
          <ul className="divide-y divide-border" aria-label="Lista de oportunidades acionáveis">
            {filteredOpportunities.map((opportunity) => {
              const { patient } = opportunity;
              const badge = TYPE_BADGE_CONFIG[opportunity.type];
              const BadgeIcon = badge.Icon;
              const operationalPhone = getOperationalPhone(patient);
              const usesGuardian = Boolean(patient.guardian?.phone_e164);
              const actionLink = getOpportunityActionLink(opportunity);

              return (
                <li
                  key={opportunity.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          badge.className,
                        )}
                      >
                        <BadgeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {OPPORTUNITY_TYPE_LABELS[opportunity.type]}
                      </span>

                      <Link
                        to={`/pacientes/${patient.id}`}
                        className="font-medium text-text-strong hover:text-primary hover:underline"
                      >
                        {patient.full_name}
                      </Link>

                      <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {formatDaysPendingBadge(opportunity.daysPending)}
                      </span>

                      {opportunity.type === "orcamento_aberto" &&
                        opportunity.planTotalCents !== undefined && (
                          <span className="rounded-full border border-success/30 bg-success-50 px-2.5 py-0.5 text-xs font-semibold text-success-700">
                            {formatCentsToBRL(opportunity.planTotalCents)}
                          </span>
                        )}
                    </div>

                    <p className="text-sm text-text-soft">{opportunity.summary}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 text-text-strong">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        {formatPhoneBR(operationalPhone)}
                      </span>
                      {usesGuardian && patient.guardian && (
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          Via responsável: {patient.guardian.full_name} (
                          {patient.guardian.relationship})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Enviar WhatsApp para ${patient.full_name} (${OPPORTUNITY_TYPE_LABELS[opportunity.type]})`}
                      onClick={() => handleOpenWhatsApp(opportunity)}
                    >
                      <MessageCircle className="mr-1.5 h-4 w-4 text-success" aria-hidden="true" />
                      WhatsApp
                    </Button>

                    <Button asChild size="sm">
                      <Link to={actionLink.to}>
                        {actionLink.label === "Abrir orçamento" ? (
                          <FileSpreadsheet className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        ) : (
                          <CalendarPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        )}
                        {actionLink.label}
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
