import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Ban, CheckCircle2, Clock, Download, Search, Wallet } from "lucide-react";
import type { ID, LocalDate, Patient, Transaction } from "@/shared/types/domain";
import { formatLocalDateBR } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import {
  buildReceivablesCsv,
  classifyReceivableDueState,
  downloadCsvFile,
  selectReceivables,
  summarizeReceivables,
  type ReceivableDueState,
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

interface ReceivablesTableProps {
  transactions: readonly Transaction[];
  patients: readonly Patient[];
  today: LocalDate;
  canWrite: boolean;
  canCancel: boolean;
  onSettle: (transaction: Transaction) => void;
  onCancel: (transaction: Transaction) => void;
}

const DUE_STATE_META: Record<
  ReceivableDueState,
  { label: string; className: string; Icon: typeof Clock }
> = {
  atrasado: {
    label: "Em atraso",
    className: "border-destructive/30 bg-destructive-50 text-destructive-700",
    Icon: AlertTriangle,
  },
  vence_hoje: {
    label: "Vence hoje",
    className: "border-warning/30 bg-warning-50 text-warning-700",
    Icon: Clock,
  },
  a_vencer: {
    label: "A vencer",
    className: "border-primary-100 bg-primary-50 text-primary-800",
    Icon: CheckCircle2,
  },
};

export function ReceivablesTable({
  transactions,
  patients,
  today,
  canWrite,
  canCancel,
  onSettle,
  onCancel,
}: ReceivablesTableProps) {
  const [search, setSearch] = useState("");
  const [dueStateFilter, setDueStateFilter] = useState<ReceivableDueState | "all">("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const patientNamesById = useMemo(
    () => new Map<ID, string>(patients.map((p) => [p.id, p.full_name])),
    [patients],
  );

  const filtered = useMemo(
    () =>
      selectReceivables(transactions, {
        today,
        dueState: dueStateFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        search,
        patientNamesById,
      }),
    [dueStateFilter, fromDate, patientNamesById, search, toDate, today, transactions],
  );

  const summary = useMemo(() => summarizeReceivables(filtered, today), [filtered, today]);
  const hasFilters = Boolean(search || dueStateFilter !== "all" || fromDate || toDate);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-4">
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="receivables-search">Buscar contas a receber</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="receivables-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Paciente, parcela, descrição ou categoria..."
              className="pl-8"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="receivables-due-filter">Situação do vencimento</Label>
          <Select
            value={dueStateFilter}
            onValueChange={(value) => setDueStateFilter(value as ReceivableDueState | "all")}
          >
            <SelectTrigger id="receivables-due-filter" aria-label="Situação do vencimento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os vencimentos</SelectItem>
              <SelectItem value="atrasado">Em atraso</SelectItem>
              <SelectItem value="vence_hoje">Vence hoje</SelectItem>
              <SelectItem value="a_vencer">A vencer</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="receivables-from">De</Label>
            <Input
              id="receivables-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="receivables-to">Até</Label>
            <Input
              id="receivables-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Exibindo <strong className="text-text-strong">{summary.count}</strong>{" "}
            parcela(s)/receita(s) em aberto · Total filtrado:{" "}
            <strong className="font-mono text-text-strong">
              {formatCentsToBRL(summary.totalPendingCents)}
            </strong>
          </span>
          {summary.overdueCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive-50 px-2.5 py-0.5 font-medium text-destructive-700">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {summary.overdueCount} em atraso ({formatCentsToBRL(summary.overdueCents)})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setDueStateFilter("all");
                setFromDate("");
                setToDate("");
              }}
            >
              Limpar filtros
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={filtered.length === 0}
            onClick={() => {
              const csv = buildReceivablesCsv(filtered, patientNamesById, today);
              downloadCsvFile(`contas-a-receber-${today}.csv`, csv);
            }}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Exportar CSV
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nenhuma conta a receber encontrada"
          description="Parcelas de planos aprovados e entradas manuais pendentes aparecerão aqui por data de vencimento."
        />
      ) : (
        <div className="rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vencimento</TableHead>
                <TableHead>Descrição / Origem</TableHead>
                <TableHead>Paciente</TableHead>
                <TableHead className="text-right">Valor integral</TableHead>
                {(canWrite || canCancel) && <TableHead className="text-right">Ações</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((tx) => {
                const dueState = classifyReceivableDueState(tx.due_date, today);
                const meta = DUE_STATE_META[dueState];
                const Icon = meta.Icon;
                const patientName = tx.patient_id
                  ? (patientNamesById.get(tx.patient_id) ?? "Paciente")
                  : "Avulso (sem paciente)";

                return (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-1">
                        <span className="block font-medium text-text-strong">
                          {formatLocalDateBR(tx.due_date)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.className}`}
                        >
                          <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{meta.label}</span>
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-text-strong">{tx.description}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{tx.category}</span>
                        {tx.installment_no && tx.installment_count && (
                          <span>
                            · Parcela {tx.installment_no}/{tx.installment_count}
                          </span>
                        )}
                        {tx.patient_id && tx.treatment_plan_id && (
                          <Link
                            to={`/pacientes/${tx.patient_id}/planos/${tx.treatment_plan_id}`}
                            className="font-medium text-primary underline-offset-2 hover:underline"
                          >
                            Ver plano
                          </Link>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-text-strong">{patientName}</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-text-strong">
                      {formatCentsToBRL(tx.amount_cents)}
                    </TableCell>
                    {(canWrite || canCancel) && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {canWrite && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => onSettle(tx)}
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
                              onClick={() => onCancel(tx)}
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
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
