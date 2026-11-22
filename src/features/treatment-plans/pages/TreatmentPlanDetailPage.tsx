import { Link, useOutletContext, useParams } from "react-router-dom";
import type { PatientOutletContext } from "@/features/clinical";
import { useTreatmentPlanQuery } from "@/features/treatment-plans/hooks/use-treatment-plans";
import { TreatmentBudgetBuilder } from "@/features/treatment-plans/components/TreatmentBudgetBuilder";
import { Button } from "@/components/ui/button";

export function TreatmentPlanDetailPage() {
  const { planId } = useParams<{ planId: string }>();
  const { patient } = useOutletContext<PatientOutletContext>();
  const { data: details, isLoading } = useTreatmentPlanQuery(planId);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
        Carregando orçamento...
      </div>
    );
  }

  if (!details || details.plan.patient_id !== patient.id) {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Plano de tratamento não encontrado para este paciente.
        </p>
        <Button asChild variant="outline">
          <Link to={`/pacientes/${patient.id}/planos`}>Voltar aos planos</Link>
        </Button>
      </div>
    );
  }

  return <TreatmentBudgetBuilder details={details} patient={patient} />;
}
