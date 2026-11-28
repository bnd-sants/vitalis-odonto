import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { CalendarPlus, ChevronRight, ClipboardCheck, Clock, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { formatISODateTimeBR } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import { hasPermission, useSessionQuery } from "@/features/auth";
import type { PatientOutletContext } from "@/features/clinical";
import { buildSchedulePrefillUrl } from "@/features/patients";
import { resolveFaceLabel, usePreliminaryPlanItemsQuery } from "@/features/odontogram";
import {
  findProcedureByCode,
  suggestProcedureForCondition,
} from "@/features/treatment-plans/lib/procedure-catalog";
import {
  useCreateDraftPlanMutation,
  usePatientTreatmentPlansQuery,
  usePendingTreatmentItemsQuery,
} from "@/features/treatment-plans/hooks/use-treatment-plans";
import { StatusPill } from "@/shared/components/StatusPill";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function TreatmentPlanListPage() {
  const navigate = useNavigate();
  const { patient } = useOutletContext<PatientOutletContext>();
  const { data: session } = useSessionQuery();
  const canWrite = hasPermission(session?.user, "plans:write");

  const { data: plans = [], isLoading } = usePatientTreatmentPlansQuery(patient.id);
  const { data: pendingQueue = [] } = usePendingTreatmentItemsQuery(patient.id);
  const { data: preliminaryItems = [] } = usePreliminaryPlanItemsQuery(patient.id);
  const createDraftMutation = useCreateDraftPlanMutation(patient.id);

  const handleCreateBlankDraft = async () => {
    try {
      const created = await createDraftMutation.mutateAsync({});
      toast.success("Novo orçamento em rascunho criado.");
      navigate(`/pacientes/${patient.id}/planos/${created.plan.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar orçamento.");
    }
  };

  const handleCreateFromOdontogram = async () => {
    try {
      const items = preliminaryItems.map((prelim) => {
        const proc = suggestProcedureForCondition(prelim.source_state);
        return {
          odontogram_record_id: prelim.odontogram_record_id,
          procedure_code: proc.code,
          procedure_name: prelim.procedure_label,
          tooth_fdi: prelim.tooth_fdi,
          faces: [...prelim.faces],
          quantity: 1,
          unit_price_cents: proc.default_price_cents,
        };
      });
      const created = await createDraftMutation.mutateAsync({ items });
      toast.success("Orçamento criado com os itens do odontograma.");
      navigate(`/pacientes/${patient.id}/planos/${created.plan.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao importar itens do odontograma.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-text-strong">
            Planos de Tratamento e Orçamentos
          </h2>
          <p className="text-sm text-muted-foreground">
            Orçamentos versionados em centavos, aprovação atômica e fila de próximas etapas.
          </p>
        </div>

        {canWrite && (
          <div className="flex flex-wrap gap-2">
            {preliminaryItems.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                disabled={createDraftMutation.isPending}
                onClick={handleCreateFromOdontogram}
              >
                <ClipboardCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Criar orçamento com itens do odontograma ({preliminaryItems.length})
              </Button>
            )}
            <Button
              type="button"
              disabled={createDraftMutation.isPending}
              onClick={handleCreateBlankDraft}
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Novo orçamento
            </Button>
          </div>
        )}
      </div>

      {/* Fila operacional OR-07: próximos itens pendentes para recepção agendar */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarPlus className="h-4 w-4 text-primary" aria-hidden="true" />
            Próximos itens pendentes para agendar ({pendingQueue.length})
          </CardTitle>
          <CardDescription>
            Procedimentos planejados ou em execução de planos aprovados (prontos para agendamento
            pela recepção).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pendingQueue.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhum procedimento pendente de agendamento em planos aprovados.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {pendingQueue.map(({ plan_id, dentist_id, item }) => {
                const tooth = item.tooth_fdi;
                const facesLabel =
                  tooth && item.faces.length > 0
                    ? item.faces.map((f) => resolveFaceLabel(tooth, f).code).join(", ")
                    : tooth
                      ? "Dente inteiro"
                      : "Geral";
                const ownerPlan = plans.find((entry) => entry.plan.id === plan_id)?.plan;
                const resolvedDentistId = dentist_id || ownerPlan?.dentist_id;
                const estimatedDurationMin =
                  findProcedureByCode(item.procedure_code)?.default_duration_min ?? 30;
                const reasonText =
                  tooth &&
                  !item.procedure_name.toLowerCase().includes(`dente ${tooth.toLowerCase()}`)
                    ? `${item.procedure_name} — Dente ${tooth}`
                    : item.procedure_name;
                const scheduleUrl = buildSchedulePrefillUrl({
                  patientId: patient.id,
                  dentistId: resolvedDentistId,
                  duration: estimatedDurationMin,
                  reason: reasonText,
                });

                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-text-strong">{item.procedure_name}</div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{tooth ? `Dente ${tooth} · ${facesLabel}` : facesLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                          <Clock className="h-3 w-3 text-primary" aria-hidden="true" />
                          Duração estimada: {estimatedDurationMin} min
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Plano{" "}
                          <Link
                            to={`/pacientes/${patient.id}/planos/${plan_id}`}
                            className="underline hover:text-primary"
                          >
                            abrir detalhes
                          </Link>
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={item.status} />
                      <Button asChild size="sm" variant="outline">
                        <Link to={scheduleUrl}>
                          <CalendarPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Agendar próxima etapa
                        </Link>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Lista de planos */}
      {isLoading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          Carregando orçamentos...
        </div>
      ) : plans.length === 0 ? (
        <EmptyState
          title="Nenhum orçamento cadastrado"
          description="Crie um orçamento do zero ou a partir dos achados enviados pelo odontograma."
        />
      ) : (
        <div className="grid gap-4">
          {plans.map(({ plan, items, transactions }) => {
            const activeCount = items.filter((i) => i.status !== "cancelado").length;
            return (
              <Card key={plan.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-text-strong">
                        Plano de {formatISODateTimeBR(plan.created_at)}
                      </span>
                      <StatusPill status={plan.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {activeCount} procedimento(s) · Total:{" "}
                      <strong className="font-mono text-text-strong">
                        {formatCentsToBRL(plan.total_cents)}
                      </strong>
                      {transactions.length > 0
                        ? ` · ${transactions.length} parcela(s) gerada(s)`
                        : " · Rascunho editável"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link to={`/orcamentos/${plan.id}/imprimir`}>
                        <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        Imprimir
                      </Link>
                    </Button>
                    <Button asChild size="sm">
                      <Link to={`/pacientes/${patient.id}/planos/${plan.id}`}>
                        Abrir orçamento
                        <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
