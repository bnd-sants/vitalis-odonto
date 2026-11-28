import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { HandCoins, Percent, Users } from "lucide-react";
import type { LocalDate, PaymentMethod } from "@/shared/types/domain";
import { formatCentsToBRL, parseBRLToCents } from "@/shared/lib/money";
import {
  PAYMENT_METHOD_LABELS,
  formatBasisPointsPercent,
  type DentistCommissionRow,
} from "@/features/finance/lib/finance-rules";
import {
  useFinanceCommissionsQuery,
  usePayoutCommissionMutation,
} from "@/features/finance/hooks/use-finance";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface CommissionsPanelProps {
  today: LocalDate;
  canPayout: boolean;
}

function formatCentsEditable(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole},${frac}`;
}

export function CommissionsPanel({ today, canPayout }: CommissionsPanelProps) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const commissionsQuery = useFinanceCommissionsQuery({
    fromDate: (fromDate || undefined) as LocalDate | undefined,
    toDate: (toDate || undefined) as LocalDate | undefined,
  });
  const payoutMutation = usePayoutCommissionMutation();

  const [payoutTarget, setPayoutTarget] = useState<DentistCommissionRow | null>(null);
  const [payoutAmountInput, setPayoutAmountInput] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<PaymentMethod>("pix");
  const [payoutDate, setPayoutDate] = useState<LocalDate>(today);
  const [payoutNotes, setPayoutNotes] = useState("");
  const [payoutError, setPayoutError] = useState<string | null>(null);

  function openPayoutDialog(row: DentistCommissionRow) {
    setPayoutTarget(row);
    setPayoutAmountInput(formatCentsEditable(row.commissionCents));
    setPayoutMethod("pix");
    setPayoutDate(today);
    setPayoutNotes("");
    setPayoutError(null);
  }

  async function handleConfirmPayout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payoutTarget) {
      return;
    }
    setPayoutError(null);

    const amountCents = parseBRLToCents(payoutAmountInput);
    if (amountCents === null || amountCents <= 0) {
      setPayoutError("Informe um valor de repasse válido maior que zero.");
      return;
    }

    try {
      await payoutMutation.mutateAsync({
        dentist_id: payoutTarget.dentistId,
        amount_cents: amountCents,
        payment_method: payoutMethod,
        reference_date: payoutDate,
        notes: payoutNotes.trim() || undefined,
      });
      toast.success(
        `Repasse de ${formatCentsToBRL(amountCents)} registrado como saída paga em Folha / Repasse.`,
      );
      setPayoutTarget(null);
    } catch (error) {
      setPayoutError(
        error instanceof Error ? error.message : "Não foi possível registrar o repasse.",
      );
    }
  }

  const data = commissionsQuery.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="commissions-from">Recebimentos de</Label>
            <Input
              id="commissions-from"
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="commissions-to">Até</Label>
            <Input
              id="commissions-to"
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </div>
          {(fromDate || toDate) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
            >
              Limpar período
            </Button>
          )}
        </div>

        {data && (
          <div className="flex items-center gap-2 rounded-md border border-primary/20 bg-primary-50/50 px-3 py-2 text-xs text-primary-800">
            <Percent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              MDR ativo: PIX {formatBasisPointsPercent(data.policy.mdr_bps_by_method.pix)} · Cartão{" "}
              {formatBasisPointsPercent(data.policy.mdr_bps_by_method.cartao)} · Dinheiro{" "}
              {formatBasisPointsPercent(data.policy.mdr_bps_by_method.dinheiro)}
            </span>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HandCoins className="h-4 w-4 text-primary" aria-hidden="true" />
            {data?.scope === "own"
              ? "Minhas Comissões (Repasse Líquido)"
              : "Comissões e Repasses por Dentista"}
          </CardTitle>
          <CardDescription>
            Apurado somente sobre receitas <strong>Pagas</strong> vinculadas a planos de tratamento,
            deduzindo MDR do meio de pagamento e custo proporcional de procedimento/laboratório em
            centavos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {commissionsQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Calculando comissões...
            </p>
          ) : !data || data.rows.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Nenhum dentista elegível encontrado"
              description="Configure a equipe e o percentual de comissão dos dentistas em Configurações."
            />
          ) : (
            <div className="rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dentista</TableHead>
                    <TableHead className="text-right">Bruto recebido</TableHead>
                    <TableHead className="text-right">MDR descontado</TableHead>
                    <TableHead className="text-right">Custo lab/material</TableHead>
                    <TableHead className="text-right">Base líquida</TableHead>
                    <TableHead className="text-right">% Comissão</TableHead>
                    <TableHead className="text-right">Repasse líquido</TableHead>
                    {canPayout && <TableHead className="text-right">Ações</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row) => (
                    <TableRow key={row.dentistId}>
                      <TableCell>
                        <p className="font-medium text-text-strong">{row.dentistName}</p>
                        <p className="text-xs text-muted-foreground">
                          {row.cro ? `${row.cro} · ` : ""}
                          {row.paidTransactionCount} recebimento(s)
                        </p>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatCentsToBRL(row.grossReceivedCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-destructive-700">
                        -{formatCentsToBRL(row.mdrFeeCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-destructive-700">
                        -{formatCentsToBRL(row.procedureCostCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-medium">
                        {formatCentsToBRL(row.netBaseCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatBasisPointsPercent(row.commissionRateBps)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm font-semibold text-success-700">
                        {formatCentsToBRL(row.commissionCents)}
                      </TableCell>
                      {canPayout && (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={row.commissionCents <= 0}
                            aria-label={`Registrar repasse para ${row.dentistName}`}
                            onClick={() => openPayoutDialog(row)}
                          >
                            Registrar repasse
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/40 font-semibold">
                    <TableCell>Total</TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {formatCentsToBRL(data.totalGrossReceivedCents)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-destructive-700">
                      -{formatCentsToBRL(data.totalMdrFeeCents)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-destructive-700">
                      -{formatCentsToBRL(data.totalProcedureCostCents)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {formatCentsToBRL(data.totalNetBaseCents)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">-</TableCell>
                    <TableCell className="text-right font-mono text-sm text-success-700">
                      {formatCentsToBRL(data.totalCommissionCents)}
                    </TableCell>
                    {canPayout && <TableCell />}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(payoutTarget)}
        onOpenChange={(open) => {
          if (!open) setPayoutTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar repasse de comissão</DialogTitle>
            <DialogDescription>
              Gera uma saída paga na categoria <strong>Folha / Repasse</strong> diretamente no fluxo
              de caixa da clínica.
            </DialogDescription>
          </DialogHeader>

          {payoutTarget && (
            <form onSubmit={(event) => void handleConfirmPayout(event)} className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <p className="font-semibold text-text-strong">{payoutTarget.dentistName}</p>
                <p className="text-muted-foreground">
                  Repasse líquido apurado:{" "}
                  <strong className="font-mono text-success-700">
                    {formatCentsToBRL(payoutTarget.commissionCents)}
                  </strong>
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="payout-amount">Valor do repasse (R$)</Label>
                  <Input
                    id="payout-amount"
                    inputMode="decimal"
                    value={payoutAmountInput}
                    onChange={(event) => setPayoutAmountInput(event.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="payout-date">Data do repasse</Label>
                  <Input
                    id="payout-date"
                    type="date"
                    value={payoutDate}
                    onChange={(event) => setPayoutDate(event.target.value as LocalDate)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payout-method">Meio de pagamento</Label>
                <Select
                  value={payoutMethod}
                  onValueChange={(value) => setPayoutMethod(value as PaymentMethod)}
                >
                  <SelectTrigger id="payout-method" aria-label="Meio de pagamento do repasse">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
                      <SelectItem key={method} value={method}>
                        {PAYMENT_METHOD_LABELS[method]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payout-notes">Observação (opcional)</Label>
                <Input
                  id="payout-notes"
                  value={payoutNotes}
                  onChange={(event) => setPayoutNotes(event.target.value)}
                  placeholder="Ex.: Competência Nov/2026"
                />
              </div>

              {payoutError && (
                <p
                  role="alert"
                  className="rounded-md bg-destructive-50 px-3 py-2 text-xs text-destructive-700"
                >
                  {payoutError}
                </p>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPayoutTarget(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={payoutMutation.isPending}>
                  Confirmar repasse
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
