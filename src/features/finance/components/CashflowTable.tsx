import { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Ban, Download, Receipt, Search } from "lucide-react";
import type {
  ID,
  Patient,
  PaymentMethod,
  Transaction,
  TransactionKind,
} from "@/shared/types/domain";
import {
  CLINIC_TIMEZONE,
  formatISODateTimeBR,
  formatLocalDateBR,
  getTodayLocalDate,
} from "@/shared/lib/date";
import { formatCentsToBRL, formatSignedCentsToBRL } from "@/shared/lib/money";
import {
  PAYMENT_METHOD_LABELS,
  TRANSACTION_KIND_LABELS,
  buildCashflowCsv,
  computeCashflowSummary,
  downloadCsvFile,
  selectRealizedCashflow,
} from "@/features/finance/lib/finance-rules";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/components/ui/button";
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

interface CashflowTableProps {
  transactions: readonly Transaction[];
  patients: readonly Patient[];
  canCancel: boolean;
  onCancel: (transaction: Transaction) => void;
}

export function CashflowTable({ transactions, patients, canCancel, onCancel }: CashflowTableProps) {
  const [kindFilter, setKindFilter] = useState<TransactionKind | "all">("all");
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | "all">("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");

  const patientNamesById = useMemo(
    () => new Map<ID, string>(patients.map((p) => [p.id, p.full_name])),
    [patients],
  );

  // Realized-only transactions (`status === "pago"`): pending and cancelled NEVER enter cashflow (`FI-05`).
  const realized = useMemo(
    () =>
      selectRealizedCashflow(transactions, {
        kind: kindFilter,
        paymentMethod: methodFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        search,
        patientNamesById,
        timeZone: CLINIC_TIMEZONE,
      }),
    [fromDate, kindFilter, methodFilter, patientNamesById, search, toDate, transactions],
  );

  const summary = useMemo(() => computeCashflowSummary(realized, CLINIC_TIMEZONE), [realized]);
  const hasFilters = Boolean(
    search || kindFilter !== "all" || methodFilter !== "all" || fromDate || toDate,
  );

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-primary/20 bg-primary-50/50 px-3.5 py-2.5 text-xs text-primary-800">
        Totais diários calculados exclusivamente sobre lançamentos <strong>Pagos</strong> na data
        local do recebimento/pagamento (<code>America/Sao_Paulo</code>). Parcelas pendentes e
        lançamentos cancelados não compõem o caixa realizado.
      </div>

      <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-5">
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="cashflow-search">Buscar no caixa realizado</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="cashflow-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Descrição, categoria ou paciente..."
              className="pl-8"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cashflow-kind-filter">Tipo</Label>
          <Select
            value={kindFilter}
            onValueChange={(value) => setKindFilter(value as TransactionKind | "all")}
          >
            <SelectTrigger id="cashflow-kind-filter" aria-label="Filtrar tipo de fluxo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Entradas e saídas</SelectItem>
              <SelectItem value="receita">Somente entradas</SelectItem>
              <SelectItem value="despesa">Somente saídas</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cashflow-method-filter">Meio de pagamento</Label>
          <Select
            value={methodFilter}
            onValueChange={(value) => setMethodFilter(value as PaymentMethod | "all")}
          >
            <SelectTrigger id="cashflow-method-filter" aria-label="Filtrar meio de pagamento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os meios</SelectItem>
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
                <SelectItem key={method} value={method}>
                  {PAYMENT_METHOD_LABELS[method]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="cashflow-from">Pago de</Label>
            <Input
              id="cashflow-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cashflow-to">Pago até</Label>
            <Input
              id="cashflow-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setKindFilter("all");
              setMethodFilter("all");
              setFromDate("");
              setToDate("");
              setSearch("");
            }}
          >
            Limpar filtros
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={realized.length === 0}
          onClick={() => {
            const csv = buildCashflowCsv(realized, patientNamesById, CLINIC_TIMEZONE);
            downloadCsvFile(`fluxo-de-caixa-${getTodayLocalDate()}.csv`, csv);
          }}
        >
          <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Exportar CSV
        </Button>
      </div>

      {realized.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Nenhuma movimentação paga no período"
          description="Dê baixa integral em uma parcela ou registre uma entrada/saída paga para visualizar os totais diários."
        />
      ) : (
        <>
          <section aria-label="Resumo diário por data de pagamento" className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-text-strong">
              Totais diários por data de pagamento (local)
            </h3>
            <div className="rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead className="text-right">Qtd.</TableHead>
                    <TableHead className="text-right">Entradas</TableHead>
                    <TableHead className="text-right">Saídas</TableHead>
                    <TableHead className="text-right">Saldo do dia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.daily.map((row) => (
                    <TableRow key={row.date}>
                      <TableCell className="font-medium text-text-strong">
                        {formatLocalDateBR(row.date)}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {row.count}
                      </TableCell>
                      <TableCell className="text-right font-mono text-success-700">
                        {formatCentsToBRL(row.incomeCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-destructive-700">
                        {formatCentsToBRL(row.expenseCents)}
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono font-semibold ${
                          row.netBalanceCents >= 0 ? "text-text-strong" : "text-destructive-700"
                        }`}
                      >
                        {formatSignedCentsToBRL(row.netBalanceCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/40 font-semibold">
                    <TableCell>Total do período filtrado</TableCell>
                    <TableCell className="text-right">{summary.paidCount}</TableCell>
                    <TableCell className="text-right font-mono text-success-700">
                      {formatCentsToBRL(summary.totalIncomeCents)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-destructive-700">
                      {formatCentsToBRL(summary.totalExpenseCents)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono ${
                        summary.netBalanceCents >= 0 ? "text-text-strong" : "text-destructive-700"
                      }`}
                    >
                      {formatSignedCentsToBRL(summary.netBalanceCents)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </section>

          <section aria-label="Movimentações realizadas" className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-text-strong">
              Lançamentos pagos no período
            </h3>
            <div className="rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pago em</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Descrição / Categoria</TableHead>
                    <TableHead>Meio</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    {canCancel && <TableHead className="text-right">Auditoria</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {realized.map((tx) => {
                    const patientName = tx.patient_id
                      ? patientNamesById.get(tx.patient_id)
                      : undefined;
                    const isIncome = tx.kind === "receita";
                    return (
                      <TableRow key={tx.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {tx.paid_at ? formatISODateTimeBR(tx.paid_at, CLINIC_TIMEZONE) : "-"}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
                              isIncome
                                ? "border-success/30 bg-success-50 text-success-700"
                                : "border-destructive/30 bg-destructive-50 text-destructive-700"
                            }`}
                          >
                            {isIncome ? (
                              <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{TRANSACTION_KIND_LABELS[tx.kind]}</span>
                          </span>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-text-strong">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {tx.category}
                            {patientName ? ` · ${patientName}` : ""}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs font-medium text-text-strong">
                          {tx.payment_method ? PAYMENT_METHOD_LABELS[tx.payment_method] : "-"}
                        </TableCell>
                        <TableCell
                          className={`text-right font-mono font-semibold ${
                            isIncome ? "text-success-700" : "text-destructive-700"
                          }`}
                        >
                          {isIncome ? "+" : "-"} {formatCentsToBRL(tx.amount_cents)}
                        </TableCell>
                        {canCancel && (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onCancel(tx)}
                              aria-label={`Cancelar ${tx.description}`}
                            >
                              <Ban className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                              Cancelar
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
