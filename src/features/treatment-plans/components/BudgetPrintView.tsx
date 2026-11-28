import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { formatISODateTimeBR, formatLocalDateBR } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { sharedDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import { DEMO_USERS, useSessionQuery } from "@/features/auth";
import { usePatientQuery } from "@/features/patients";
import { resolveFaceLabel } from "@/features/odontogram";
import { useTreatmentPlanQuery } from "@/features/treatment-plans/hooks/use-treatment-plans";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";

export function BudgetPrintView() {
  const { planId } = useParams<{ planId: string }>();
  const { data: session } = useSessionQuery();
  const { data: details, isLoading } = useTreatmentPlanQuery(planId);
  const { data: patient, isLoading: isPatientLoading } = usePatientQuery(details?.plan.patient_id);

  if (isLoading || (Boolean(details?.plan.patient_id) && isPatientLoading)) {
    return (
      <div className="rounded-lg border border-border bg-white p-8 text-center text-sm text-muted-foreground">
        Carregando documento para impressão...
      </div>
    );
  }

  if (!details) {
    return (
      <div className="space-y-4 rounded-lg border border-border bg-white p-8 text-center">
        <p className="text-sm text-muted-foreground">Orçamento não encontrado nesta clínica.</p>
        <Button asChild variant="outline" className="no-print">
          <Link to="/pacientes">Voltar para Pacientes</Link>
        </Button>
      </div>
    );
  }

  const { plan, items, transactions } = details;
  const dentist =
    sharedDemoDirectoryStore.findUserById(plan.clinic_id, plan.dentist_id) ??
    (session?.user.id === plan.dentist_id ? session.user : undefined) ??
    DEMO_USERS.find((u) => u.id === plan.dentist_id);
  const activeItems = items.filter((item) => item.status !== "cancelado");

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white px-4 py-3 shadow-xs print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link to={`/pacientes/${plan.patient_id}/planos/${plan.id}`}>
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Voltar ao orçamento
          </Link>
        </Button>
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Imprimir / Salvar PDF
        </Button>
      </div>

      <article
        aria-label="Orçamento odontológico A4"
        className="rounded-lg border border-border bg-white p-8 text-text-strong shadow-xs print:border-0 print:p-0 print:shadow-none"
      >
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="font-display text-xl font-bold">
              {session?.clinic.name ?? "Vitalis Odonto"}
            </h1>
            <p className="text-xs text-muted-foreground">
              Plano de Tratamento e Orçamento Odontológico
              {plan.title ? ` — ${plan.title}` : ""}
            </p>
          </div>
          <div className="text-right text-xs">
            <div className="mb-1 flex justify-end">
              <StatusPill status={plan.status} />
            </div>
            <p>Emissão: {formatISODateTimeBR(plan.created_at)}</p>
            {plan.valid_until && <p>Validade: {formatLocalDateBR(plan.valid_until)}</p>}
            {plan.approved_at && <p>Aprovado em: {formatISODateTimeBR(plan.approved_at)}</p>}
          </div>
        </header>

        <section className="mt-4 grid gap-4 border-b border-border pb-4 text-xs sm:grid-cols-2">
          <div>
            <h2 className="font-semibold uppercase tracking-wide text-muted-foreground">
              Paciente
            </h2>
            <p className="mt-1 text-sm font-semibold">{patient?.full_name ?? "Paciente"}</p>
            {patient && (
              <>
                <p>Nascimento: {formatLocalDateBR(patient.birth_date)}</p>
                {patient.cpf && <p>CPF: {formatCPF(patient.cpf)}</p>}
                <p>Contato: {formatPhoneBR(getOperationalPhone(patient))}</p>
                {patient.guardian && (
                  <p>
                    Responsável: {patient.guardian.full_name} ({patient.guardian.relationship})
                  </p>
                )}
              </>
            )}
          </div>

          <div>
            <h2 className="font-semibold uppercase tracking-wide text-muted-foreground">
              Cirurgião-Dentista Responsável
            </h2>
            <p className="mt-1 text-sm font-semibold">{dentist?.full_name ?? "Dentista"}</p>
            {dentist?.cro && <p>{dentist.cro}</p>}
          </div>
        </section>

        <section className="mt-5">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Procedimentos previstos
          </h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-2">Procedimento</th>
                <th className="py-2 pr-2">Dente / Faces</th>
                <th className="py-2 pr-2 text-right">Qtd.</th>
                <th className="py-2 pr-2 text-right">Unitário</th>
                <th className="py-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {activeItems.map((item) => {
                const tooth = item.tooth_fdi;
                const facesLabel =
                  tooth && item.faces.length > 0
                    ? item.faces.map((f) => resolveFaceLabel(tooth, f).code).join(", ")
                    : tooth
                      ? "Dente inteiro"
                      : "Arcada / Geral";
                return (
                  <tr key={item.id} className="border-b border-border/60">
                    <td className="py-2 pr-2">
                      <span className="font-medium">{item.procedure_name}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">
                        ({item.procedure_code})
                      </span>
                    </td>
                    <td className="py-2 pr-2">{tooth ? `${tooth} · ${facesLabel}` : facesLabel}</td>
                    <td className="py-2 pr-2 text-right">{item.quantity}</td>
                    <td className="py-2 pr-2 text-right font-mono">
                      {formatCentsToBRL(item.unit_price_cents)}
                    </td>
                    <td className="py-2 text-right font-mono font-medium">
                      {formatCentsToBRL(
                        (item.quantity * item.unit_price_cents) as typeof item.unit_price_cents,
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="mt-5 flex justify-end">
          <div className="w-full max-w-xs space-y-1.5 rounded-md border border-border p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal:</span>
              <span className="font-mono">{formatCentsToBRL(plan.subtotal_cents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Desconto:</span>
              <span className="font-mono">-{formatCentsToBRL(plan.discount_cents)}</span>
            </div>
            {plan.discount_reason && (
              <p className="text-[11px] text-muted-foreground">
                Justificativa do desconto: {plan.discount_reason}
              </p>
            )}
            <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold">
              <span>Total líquido:</span>
              <span className="font-mono">{formatCentsToBRL(plan.total_cents)}</span>
            </div>
          </div>
        </section>

        <section className="mt-5">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Condição de pagamento e parcelas
          </h2>
          {transactions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Orçamento em rascunho — parcelas serão definidas e geradas no momento da aprovação.
            </p>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-1.5 pr-2">Parcela</th>
                  <th className="py-1.5 pr-2">Descrição</th>
                  <th className="py-1.5 pr-2">Vencimento</th>
                  <th className="py-1.5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-b border-border/60">
                    <td className="py-1.5 pr-2 font-medium">
                      {tx.installment_no}/{tx.installment_count}
                    </td>
                    <td className="py-1.5 pr-2">{tx.description}</td>
                    <td className="py-1.5 pr-2">{formatLocalDateBR(tx.due_date)}</td>
                    <td className="py-1.5 text-right font-mono font-medium">
                      {formatCentsToBRL(tx.amount_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <footer className="mt-12 grid gap-8 pt-6 text-center text-xs sm:grid-cols-2">
          <div>
            <div className="mx-auto w-56 border-t border-text-strong pt-1.5">
              <p className="font-semibold">{dentist?.full_name ?? "Cirurgião-Dentista"}</p>
              {dentist?.cro && <p className="text-muted-foreground">{dentist.cro}</p>}
            </div>
          </div>
          <div>
            <div className="mx-auto w-56 border-t border-text-strong pt-1.5">
              <p className="font-semibold">
                {patient?.guardian
                  ? patient.guardian.full_name
                  : (patient?.full_name ?? "Paciente")}
              </p>
              <p className="text-muted-foreground">Paciente / Responsável Legal</p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
