import { useMemo, useState } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Ban,
  CircleDollarSign,
  Plus,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import type { ID, Transaction } from "@/shared/types/domain";
import { REPOSITORY_MODE } from "@/shared/api/client";
import { DEFAULT_DISCOUNT_AUDIT_THRESHOLD_BPS } from "@/shared/api/demo-clinic-config-store";
import { formatISODateTimeBR, formatLocalDateBR, getTodayLocalDate } from "@/shared/lib/date";
import { formatCentsToBRL, formatSignedCentsToBRL } from "@/shared/lib/money";
import { StatusPill } from "@/shared/components/StatusPill";
import { EmptyState } from "@/shared/components/EmptyState";
import { hasAnyRole, hasPermission, useSessionQuery } from "@/features/auth";
import { usePatientsQuery } from "@/features/patients";
import {
  TRANSACTION_KIND_LABELS,
  computeCashflowSummary,
  selectReceivables,
  summarizeReceivables,
} from "@/features/finance/lib/finance-rules";
import {
  useCashClosingsQuery,
  useFinanceClinicPlansQuery,
  useFinancePolicyQuery,
  useFinanceTransactionsQuery,
} from "@/features/finance/hooks/use-finance";
import { ReceivablesTable } from "@/features/finance/components/ReceivablesTable";
import { CashflowTable } from "@/features/finance/components/CashflowTable";
import { ManualTransactionDialog } from "@/features/finance/components/ManualTransactionDialog";
import {
  CancelTransactionDialog,
  SettleTransactionDialog,
} from "@/features/finance/components/TransactionDialogs";
import { FinanceBiPanel } from "@/features/finance/components/FinanceBiPanel";
import { CashClosingPanel } from "@/features/finance/components/CashClosingPanel";
import { CommissionsPanel } from "@/features/finance/components/CommissionsPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function FinanceDashboardPage() {
  const { data: session, isLoading: loadingSession } = useSessionQuery();
  const canAccessFullFinance = hasPermission(session?.user, "finance:access");
  const canWrite = hasPermission(session?.user, "finance:write");
  const canCancel = hasPermission(session?.user, "finance:cancel");
  const canViewCommissions = hasPermission(session?.user, "finance:commissions_own");
  const canPayoutCommissions = hasAnyRole(session?.user, ["gestor"]);

  const { data: transactions = [], isLoading } = useFinanceTransactionsQuery();
  const { data: clinicPlans = [] } = useFinanceClinicPlansQuery();
  const { data: financePolicy } = useFinancePolicyQuery();
  const { data: cashClosings = [] } = useCashClosingsQuery();
  const { data: patients = [] } = usePatientsQuery({ includeInactive: true });

  const [manualOpen, setManualOpen] = useState(false);
  const [settlingTx, setSettlingTx] = useState<Transaction | null>(null);
  const [cancellingTx, setCancellingTx] = useState<Transaction | null>(null);

  const today = getTodayLocalDate();

  const patientNamesById = useMemo(
    () => new Map<ID, string>(patients.map((p) => [p.id, p.full_name])),
    [patients],
  );

  const allReceivables = useMemo(
    () => selectReceivables(transactions, { today }),
    [today, transactions],
  );
  const receivablesSummary = useMemo(
    () => summarizeReceivables(allReceivables, today),
    [allReceivables, today],
  );
  const cashflowSummary = useMemo(() => computeCashflowSummary(transactions), [transactions]);

  const pendingExpenses = useMemo(
    () =>
      transactions
        .filter((tx) => tx.kind === "despesa" && tx.status === "pendente")
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [transactions],
  );

  const cancelledTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.status === "cancelado")
        .sort((a, b) =>
          (b.cancelled_at ?? b.updated_at).localeCompare(a.cancelled_at ?? a.updated_at),
        ),
    [transactions],
  );

  if (loadingSession || (canAccessFullFinance && isLoading)) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
        Carregando dados financeiros...
      </div>
    );
  }

  if (!canAccessFullFinance && canViewCommissions) {
    return (
      <div className="space-y-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold text-text-strong">
              Minhas Comissões
            </h1>
            <span className="rounded-full border border-warning/40 bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-warning-700">
              DEMO ({REPOSITORY_MODE})
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Demonstrativo individual de repasses líquidos sobre recebimentos de planos de
            tratamento.
          </p>
        </div>

        <CommissionsPanel today={today} canPayout={false} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold text-text-strong">
              Financeiro da Clínica
            </h1>
            <span className="rounded-full border border-warning/40 bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-warning-700">
              DEMO ({REPOSITORY_MODE})
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Contas a receber por vencimento, baixa integral (PIX/cartão/dinheiro) e fluxo de caixa
            realizado em centavos.
          </p>
        </div>

        {canWrite && (
          <Button type="button" onClick={() => setManualOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Novo lançamento manual
          </Button>
        )}
      </div>

      <section aria-label="Resumo financeiro" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <ArrowUpCircle className="h-4 w-4 text-success-700" aria-hidden="true" />
              Entradas realizadas
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-success-700">
              {formatCentsToBRL(cashflowSummary.totalIncomeCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Somente receitas com status Pago
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <ArrowDownCircle className="h-4 w-4 text-destructive-700" aria-hidden="true" />
              Saídas realizadas
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-destructive-700">
              {formatCentsToBRL(cashflowSummary.totalExpenseCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Somente despesas com status Pago
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <CircleDollarSign className="h-4 w-4 text-primary" aria-hidden="true" />
              Saldo realizado (caixa)
            </CardDescription>
            <CardTitle
              className={`font-mono text-2xl ${
                cashflowSummary.netBalanceCents >= 0 ? "text-text-strong" : "text-destructive-700"
              }`}
            >
              {formatSignedCentsToBRL(cashflowSummary.netBalanceCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Não inclui pendentes nem cancelados
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Wallet className="h-4 w-4 text-warning-700" aria-hidden="true" />
              Contas a receber (pendente)
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-text-strong">
              {formatCentsToBRL(receivablesSummary.totalPendingCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {receivablesSummary.count} em aberto · {receivablesSummary.overdueCount} em atraso
          </CardContent>
        </Card>
      </section>

      <Tabs defaultValue="receivables" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="receivables">Contas a receber ({allReceivables.length})</TabsTrigger>
          <TabsTrigger value="cashflow">Fluxo de caixa ({cashflowSummary.paidCount})</TabsTrigger>
          <TabsTrigger value="bi">Painel BI &amp; Auditoria</TabsTrigger>
          <TabsTrigger value="closings">Fechamento de Caixa ({cashClosings.length})</TabsTrigger>
          {canViewCommissions && <TabsTrigger value="commissions">Comissões</TabsTrigger>}
          <TabsTrigger value="cancelled">
            Cancelados / Auditoria ({cancelledTransactions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="receivables" className="space-y-6">
          <ReceivablesTable
            transactions={transactions}
            patients={patients}
            today={today}
            canWrite={canWrite}
            canCancel={canCancel}
            onSettle={setSettlingTx}
            onCancel={setCancellingTx}
          />

          {pendingExpenses.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Saídas pendentes a pagar ({pendingExpenses.length})
                </CardTitle>
                <CardDescription>
                  Despesas manuais registradas como pendentes não reduzem o saldo realizado até
                  receberem baixa.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vencimento</TableHead>
                      <TableHead>Descrição / Categoria</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      {(canWrite || canCancel) && (
                        <TableHead className="text-right">Ações</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingExpenses.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell>{formatLocalDateBR(tx.due_date)}</TableCell>
                        <TableCell>
                          <p className="font-medium text-text-strong">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">{tx.category}</p>
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-destructive-700">
                          {formatCentsToBRL(tx.amount_cents)}
                        </TableCell>
                        {(canWrite || canCancel) && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              {canWrite && (
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => setSettlingTx(tx)}
                                  aria-label={`Dar baixa em ${tx.description}`}
                                >
                                  Dar baixa
                                </Button>
                              )}
                              {canCancel && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setCancellingTx(tx)}
                                  aria-label={`Cancelar ${tx.description}`}
                                >
                                  <Ban className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                  Cancelar
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="cashflow">
          <CashflowTable
            transactions={transactions}
            patients={patients}
            canCancel={canCancel}
            onCancel={setCancellingTx}
          />
        </TabsContent>

        <TabsContent value="bi">
          <FinanceBiPanel
            transactions={transactions}
            plans={clinicPlans}
            patients={patients}
            today={today}
            discountAuditThresholdBps={
              financePolicy?.discount_audit_threshold_bps ?? DEFAULT_DISCOUNT_AUDIT_THRESHOLD_BPS
            }
          />
        </TabsContent>

        <TabsContent value="closings">
          <CashClosingPanel
            transactions={transactions}
            closings={cashClosings}
            today={today}
            canWrite={canWrite}
          />
        </TabsContent>

        {canViewCommissions && (
          <TabsContent value="commissions">
            <CommissionsPanel today={today} canPayout={canPayoutCommissions} />
          </TabsContent>
        )}

        <TabsContent value="cancelled" className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-700" aria-hidden="true" />
            <span>
              Histórico imutável sem exclusão física (`FI-06`). Somente o papel Gestor pode cancelar
              um lançamento mediante motivo obrigatório.
            </span>
          </div>

          {cancelledTransactions.length === 0 ? (
            <EmptyState
              icon={Ban}
              title="Nenhum lançamento cancelado"
              description="Cancelamentos auditáveis realizados pelo Gestor aparecerão aqui preservando valor e motivo."
            />
          ) : (
            <div className="rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cancelado em</TableHead>
                    <TableHead>Lançamento</TableHead>
                    <TableHead>Motivo (auditoria)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Valor original</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cancelledTransactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {tx.cancelled_at
                          ? formatISODateTimeBR(tx.cancelled_at)
                          : formatISODateTimeBR(tx.updated_at)}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-text-strong">{tx.description}</p>
                        <p className="text-xs text-muted-foreground">
                          {TRANSACTION_KIND_LABELS[tx.kind]} · {tx.category}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-text-strong">
                        {tx.cancel_reason ?? "Motivo não registrado"}
                      </TableCell>
                      <TableCell>
                        <StatusPill status="cancelado" />
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground line-through">
                        {formatCentsToBRL(tx.amount_cents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ManualTransactionDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        patients={patients}
        defaultDueDate={today}
      />

      <SettleTransactionDialog
        transaction={settlingTx}
        patientName={
          settlingTx?.patient_id ? patientNamesById.get(settlingTx.patient_id) : undefined
        }
        open={Boolean(settlingTx)}
        onOpenChange={(open) => {
          if (!open) setSettlingTx(null);
        }}
      />

      <CancelTransactionDialog
        transaction={cancellingTx}
        open={Boolean(cancellingTx)}
        onOpenChange={(open) => {
          if (!open) setCancellingTx(null);
        }}
      />
    </div>
  );
}
