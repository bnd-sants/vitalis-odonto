import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Lock } from "lucide-react";
import type {
  CashClosing,
  CashShift,
  LocalDate,
  PaymentMethod,
  Transaction,
} from "@/shared/types/domain";
import { CLINIC_TIMEZONE, formatISODateTimeBR, formatLocalDateBR } from "@/shared/lib/date";
import {
  formatCentsToBRL,
  formatSignedCentsToBRL,
  parseBRLToCents,
  toCents,
} from "@/shared/lib/money";
import {
  CASH_SHIFT_LABELS,
  PAYMENT_METHOD_LABELS,
  computeExpectedCashClosingByMethod,
} from "@/features/finance/lib/finance-rules";
import { useCreateCashClosingMutation } from "@/features/finance/hooks/use-finance";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

interface CashClosingPanelProps {
  transactions: readonly Transaction[];
  closings: readonly CashClosing[];
  today: LocalDate;
  canWrite: boolean;
}

const CLOSING_METHODS: readonly PaymentMethod[] = ["dinheiro", "pix", "cartao"];

function formatCentsEditable(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole},${frac}`;
}

export function CashClosingPanel({
  transactions,
  closings,
  today,
  canWrite,
}: CashClosingPanelProps) {
  const createClosing = useCreateCashClosingMutation();

  const [closingDate, setClosingDate] = useState<LocalDate>(today);
  const [shift, setShift] = useState<CashShift>("integral");
  const [countedInputs, setCountedInputs] = useState<Record<PaymentMethod, string>>({
    dinheiro: "0,00",
    pix: "0,00",
    cartao: "0,00",
  });
  const [justification, setJustification] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const expected = useMemo(
    () => computeExpectedCashClosingByMethod(transactions, closingDate, CLINIC_TIMEZONE),
    [closingDate, transactions],
  );

  const parsedCounted = useMemo(() => {
    const dinheiro = parseBRLToCents(countedInputs.dinheiro || "0");
    const pix = parseBRLToCents(countedInputs.pix || "0");
    const cartao = parseBRLToCents(countedInputs.cartao || "0");
    if (dinheiro === null || pix === null || cartao === null) {
      return null;
    }
    const total = toCents(dinheiro + pix + cartao);
    return {
      byMethod: { dinheiro, pix, cartao },
      total,
      discrepancy: total - expected.expectedTotalCents,
    };
  }, [countedInputs, expected.expectedTotalCents]);

  const hasDiscrepancy = parsedCounted !== null && parsedCounted.discrepancy !== 0;

  function handlePrefillExpected() {
    setCountedInputs({
      dinheiro: formatCentsEditable(expected.expectedByMethodCents.dinheiro),
      pix: formatCentsEditable(expected.expectedByMethodCents.pix),
      cartao: formatCentsEditable(expected.expectedByMethodCents.cartao),
    });
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!parsedCounted) {
      setErrorMessage("Informe valores conferidos válidos em reais (ex.: 150,00 ou 0,00).");
      return;
    }

    if (parsedCounted.discrepancy !== 0 && justification.trim().length < 5) {
      setErrorMessage(
        "Justificativa obrigatória (mínimo 5 caracteres) quando houver diferença entre esperado e conferido.",
      );
      return;
    }

    try {
      await createClosing.mutateAsync({
        closing_date: closingDate,
        shift,
        counted_by_method_cents: parsedCounted.byMethod,
        justification: justification.trim() || undefined,
      });
      toast.success("Fechamento de caixa registrado no histórico imutável.");
      setJustification("");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível registrar o fechamento de caixa.",
      );
    }
  }

  return (
    <div className="space-y-6">
      {canWrite && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                Conferência e Fechamento de Caixa por Turno
              </CardTitle>
              <CardDescription>
                Valor esperado calculado automaticamente sobre receitas pagas na data selecionada (
                <code>America/Sao_Paulo</code>). Registros de fechamento são imutáveis.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handlePrefillExpected}>
              Preencher com esperado
            </Button>
          </CardHeader>

          <CardContent>
            <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="closing-date">Data do fechamento</Label>
                  <Input
                    id="closing-date"
                    type="date"
                    value={closingDate}
                    onChange={(event) => setClosingDate(event.target.value as LocalDate)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="closing-shift">Turno</Label>
                  <Select value={shift} onValueChange={(value) => setShift(value as CashShift)}>
                    <SelectTrigger id="closing-shift" aria-label="Turno do fechamento">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(CASH_SHIFT_LABELS) as CashShift[]).map((key) => (
                        <SelectItem key={key} value={key}>
                          {CASH_SHIFT_LABELS[key]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-surface">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Meio de pagamento</TableHead>
                      <TableHead className="text-right">Esperado (sistema)</TableHead>
                      <TableHead className="text-right">Conferido (R$)</TableHead>
                      <TableHead className="text-right">Diferença</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {CLOSING_METHODS.map((method) => {
                      const expectedCents = expected.expectedByMethodCents[method];
                      const countedCents = parsedCounted?.byMethod[method] ?? null;
                      const diff = countedCents !== null ? countedCents - expectedCents : null;
                      const inputId = `closing-counted-${method}`;

                      return (
                        <TableRow key={method}>
                          <TableCell className="font-medium text-text-strong">
                            <Label htmlFor={inputId}>{PAYMENT_METHOD_LABELS[method]}</Label>
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm text-muted-foreground">
                            {formatCentsToBRL(expectedCents)}
                          </TableCell>
                          <TableCell className="w-44 text-right">
                            <Input
                              id={inputId}
                              aria-label={`Conferido ${PAYMENT_METHOD_LABELS[method]}`}
                              inputMode="decimal"
                              value={countedInputs[method]}
                              onChange={(event) =>
                                setCountedInputs((prev) => ({
                                  ...prev,
                                  [method]: event.target.value,
                                }))
                              }
                              className="text-right font-mono"
                            />
                          </TableCell>
                          <TableCell
                            className={`text-right font-mono text-sm font-semibold ${
                              diff === null || diff === 0
                                ? "text-success-700"
                                : "text-destructive-700"
                            }`}
                          >
                            {diff === null ? "-" : formatSignedCentsToBRL(diff)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow className="bg-muted/40 font-semibold">
                      <TableCell>Total do turno</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCentsToBRL(expected.expectedTotalCents)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {parsedCounted ? formatCentsToBRL(parsedCounted.total) : "-"}
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono ${
                          !parsedCounted || parsedCounted.discrepancy === 0
                            ? "text-success-700"
                            : "text-destructive-700"
                        }`}
                      >
                        {parsedCounted ? formatSignedCentsToBRL(parsedCounted.discrepancy) : "-"}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {expected.paidExpenseTotalCents > 0 && (
                <p className="text-xs text-muted-foreground">
                  Nota: saídas pagas nesta data totalizam{" "}
                  <strong className="font-mono">
                    {formatCentsToBRL(expected.paidExpenseTotalCents)}
                  </strong>{" "}
                  (não deduzidas do total esperado de recebimentos).
                </p>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="closing-justification">
                  Justificativa{" "}
                  {hasDiscrepancy ? (
                    <span className="text-destructive-700">(obrigatória por divergência)</span>
                  ) : (
                    <span className="text-muted-foreground">(opcional)</span>
                  )}
                </Label>
                <Textarea
                  id="closing-justification"
                  value={justification}
                  onChange={(event) => setJustification(event.target.value)}
                  rows={2}
                  placeholder={
                    hasDiscrepancy
                      ? "Explique a diferença entre o valor esperado e o valor conferido (mín. 5 caracteres)..."
                      : "Observações opcionais do turno..."
                  }
                />
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-md bg-destructive-50 px-3 py-2 text-xs text-destructive-700"
                >
                  {errorMessage}
                </p>
              )}

              <div className="flex justify-end">
                <Button type="submit" disabled={createClosing.isPending}>
                  Registrar fechamento de caixa
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            Histórico imutável de fechamentos ({closings.length})
          </CardTitle>
          <CardDescription>
            Fechamentos concluídos permanecem gravados para auditoria sem edição ou exclusão física.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {closings.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="Nenhum fechamento de caixa registrado"
              description="Realize a conferência do turno acima para registrar o primeiro fechamento imutável."
            />
          ) : (
            <div className="rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data / Turno</TableHead>
                    <TableHead className="text-right">Esperado</TableHead>
                    <TableHead className="text-right">Conferido</TableHead>
                    <TableHead className="text-right">Diferença</TableHead>
                    <TableHead>Justificativa</TableHead>
                    <TableHead>Registrado em</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {closings.map((closing) => {
                    const matched = closing.discrepancy_cents === 0;
                    return (
                      <TableRow key={closing.id}>
                        <TableCell>
                          <p className="font-medium text-text-strong">
                            {formatLocalDateBR(closing.closing_date)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Turno: {CASH_SHIFT_LABELS[closing.shift]}
                          </p>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          <p className="font-semibold text-text-strong">
                            {formatCentsToBRL(closing.expected_total_cents)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Din {formatCentsToBRL(closing.expected_by_method_cents.dinheiro)} · PIX{" "}
                            {formatCentsToBRL(closing.expected_by_method_cents.pix)} · Cart{" "}
                            {formatCentsToBRL(closing.expected_by_method_cents.cartao)}
                          </p>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          <p className="font-semibold text-text-strong">
                            {formatCentsToBRL(closing.counted_total_cents)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Din {formatCentsToBRL(closing.counted_by_method_cents.dinheiro)} · PIX{" "}
                            {formatCentsToBRL(closing.counted_by_method_cents.pix)} · Cart{" "}
                            {formatCentsToBRL(closing.counted_by_method_cents.cartao)}
                          </p>
                        </TableCell>
                        <TableCell className="text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-semibold ${
                              matched
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-destructive/30 bg-destructive-50 text-destructive-700"
                            }`}
                          >
                            {matched ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            )}
                            {formatSignedCentsToBRL(closing.discrepancy_cents)}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-xs text-xs text-text-strong">
                          {closing.justification ?? "Caixa conferido sem divergências"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatISODateTimeBR(closing.created_at, CLINIC_TIMEZONE)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
