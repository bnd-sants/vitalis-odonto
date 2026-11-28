import { useMemo } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  PieChart as PieChartIcon,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  BasisPoints,
  ID,
  LocalDate,
  Patient,
  PaymentMethod,
  Transaction,
  TreatmentPlan,
} from "@/shared/types/domain";
import { formatLocalDateBR } from "@/shared/lib/date";
import { formatCentsToBRL, toCents } from "@/shared/lib/money";
import {
  computeCashflowSummary,
  computeFinanceBiMetrics,
  formatBasisPointsPercent,
} from "@/features/finance/lib/finance-rules";
import { EmptyState } from "@/shared/components/EmptyState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface FinanceBiPanelProps {
  transactions: readonly Transaction[];
  plans: readonly TreatmentPlan[];
  patients: readonly Patient[];
  today: LocalDate;
  discountAuditThresholdBps: BasisPoints;
}

const METHOD_COLORS: Record<PaymentMethod, string> = {
  pix: "#0ea5e9",
  cartao: "#6366f1",
  dinheiro: "#10b981",
};

const PLAN_STATUS_LABELS: Record<TreatmentPlan["status"], string> = {
  rascunho: "Rascunho",
  aprovado: "Aprovado",
  em_execucao: "Em execução",
  concluido: "Concluído",
};

export function FinanceBiPanel({
  transactions,
  plans,
  patients,
  today,
  discountAuditThresholdBps,
}: FinanceBiPanelProps) {
  const patientNamesById = useMemo(
    () => new Map<ID, string>(patients.map((patient) => [patient.id, patient.full_name])),
    [patients],
  );

  const cashflow = useMemo(() => computeCashflowSummary(transactions), [transactions]);
  const bi = useMemo(
    () =>
      computeFinanceBiMetrics(transactions, plans, today, {
        discountAuditThresholdBps,
      }),
    [discountAuditThresholdBps, plans, today, transactions],
  );

  const dailyChartData = useMemo(
    () =>
      [...cashflow.daily].reverse().map((row) => ({
        dateLabel: formatLocalDateBR(row.date),
        entradas: row.incomeCents / 100,
        saidas: row.expenseCents / 100,
        incomeCents: row.incomeCents,
        expenseCents: row.expenseCents,
      })),
    [cashflow.daily],
  );

  const methodPieData = useMemo(
    () =>
      bi.paymentMethodDistribution
        .filter((row) => row.incomeCents > 0)
        .map((row) => ({
          name: row.label,
          method: row.method,
          value: row.incomeCents / 100,
          incomeCents: row.incomeCents,
          sharePercent: row.sharePercent,
        })),
    [bi.paymentMethodDistribution],
  );

  return (
    <div className="space-y-6">
      <section aria-label="Indicadores gerenciais BI" className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              Conversão de orçamentos
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-text-strong">
              {bi.budgetConversion.conversionRatePercent}%
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {bi.budgetConversion.approvedCount} aprovado(s) de {bi.budgetConversion.totalPlans}{" "}
            plano(s) · {bi.budgetConversion.draftCount} em rascunho
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <AlertTriangle className="h-4 w-4 text-destructive-700" aria-hidden="true" />
              Inadimplência (em atraso)
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-destructive-700">
              {formatCentsToBRL(bi.delinquency.overdueCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {bi.delinquency.overdueCount} parcela(s) vencida(s) ·{" "}
            {bi.delinquency.overduePatientCount} paciente(s)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <ShieldAlert className="h-4 w-4 text-warning-700" aria-hidden="true" />
              Auditoria de descontos
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-text-strong">
              {bi.exceededDiscountCount} acima do teto
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {bi.discountAudit.length} plano(s) com desconto · Teto configurado:{" "}
            {formatBasisPointsPercent(bi.thresholdBps)}
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
              Entradas vs. Saídas realizadas
            </CardTitle>
            <CardDescription>
              Evolução diária por data local de pagamento (somente lançamentos pagos).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {dailyChartData.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Nenhuma movimentação paga para exibir no gráfico.
              </p>
            ) : (
              <div className="h-64 w-full" aria-label="Gráfico Entradas vs Saídas realizadas">
                <ResponsiveContainer width="100%" height={256} minWidth={240} minHeight={200}>
                  <BarChart data={dailyChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="dateLabel" />
                    <YAxis />
                    <Tooltip
                      formatter={(value) =>
                        typeof value === "number"
                          ? formatCentsToBRL(toCents(Math.round(value * 100)))
                          : String(value)
                      }
                    />
                    <Legend />
                    <Bar dataKey="entradas" name="Entradas" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="saidas" name="Saídas" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PieChartIcon className="h-4 w-4 text-primary" aria-hidden="true" />
              Distribuição por forma de pagamento
            </CardTitle>
            <CardDescription>
              Receitas realizadas agrupadas por PIX, Cartão e Dinheiro.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {methodPieData.length > 0 ? (
              <div className="h-52 w-full" aria-label="Gráfico Distribuição por forma de pagamento">
                <ResponsiveContainer width="100%" height={208} minWidth={220} minHeight={180}>
                  <PieChart>
                    <Pie
                      data={methodPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                    >
                      {methodPieData.map((entry) => (
                        <Cell key={entry.method} fill={METHOD_COLORS[entry.method]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) =>
                        typeof value === "number"
                          ? formatCentsToBRL(toCents(Math.round(value * 100)))
                          : String(value)
                      }
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma receita paga registrada para compor a distribuição.
              </p>
            )}

            <ul className="divide-y divide-border rounded-lg border border-border">
              {bi.paymentMethodDistribution.map((row) => (
                <li
                  key={row.method}
                  className="flex items-center justify-between px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-text-strong">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: METHOD_COLORS[row.method] }}
                      aria-hidden="true"
                    />
                    {row.label} ({row.sharePercent}%)
                  </span>
                  <span className="font-mono font-semibold text-text-strong">
                    {formatCentsToBRL(row.incomeCents)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Auditoria de Descontos em Orçamentos</CardTitle>
          <CardDescription>
            Planos de tratamento com desconto aplicado. Descontos acima de{" "}
            <strong>{formatBasisPointsPercent(bi.thresholdBps)}</strong> são destacados com sua
            justificativa registrada.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {bi.discountAudit.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nenhum plano com desconto registrado"
              description="Quando um orçamento possuir desconto aplicado, ele aparecerá automaticamente aqui para auditoria."
            />
          ) : (
            <div className="rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paciente / Orçamento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                    <TableHead className="text-right">Desconto</TableHead>
                    <TableHead className="text-right">Total final</TableHead>
                    <TableHead>Política</TableHead>
                    <TableHead>Justificativa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bi.discountAudit.map((entry) => (
                    <TableRow
                      key={entry.planId}
                      className={entry.exceedsThreshold ? "bg-amber-50/60" : undefined}
                    >
                      <TableCell>
                        <p className="font-medium text-text-strong">
                          {patientNamesById.get(entry.patientId) ?? "Paciente"}
                        </p>
                        {entry.title ? (
                          <p className="text-xs text-muted-foreground">{entry.title}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {PLAN_STATUS_LABELS[entry.status]}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatCentsToBRL(entry.subtotalCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold text-destructive-700">
                        -{formatCentsToBRL(entry.discountCents)} (
                        {formatBasisPointsPercent(entry.discountBps)})
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold text-text-strong">
                        {formatCentsToBRL(entry.totalCents)}
                      </TableCell>
                      <TableCell>
                        {entry.exceedsThreshold ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive-50 px-2 py-0.5 text-[11px] font-semibold text-destructive-700">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Acima do teto
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Dentro do teto
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-text-strong">
                        {entry.discountReason ?? "Sem justificativa informada"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
