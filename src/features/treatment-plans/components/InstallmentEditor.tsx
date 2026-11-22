import { AlertTriangle, Calendar, CheckCircle2 } from "lucide-react";
import type { Cents, LocalDate } from "@/shared/types/domain";
import { formatLocalDateBR } from "@/shared/lib/date";
import { formatCentsToBRL, parseBRLToCents, toCents } from "@/shared/lib/money";
import {
  buildInstallments,
  type PlannedInstallment,
} from "@/features/treatment-plans/lib/budget-rules";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

interface InstallmentEditorProps {
  totalCents: Cents;
  installmentCount: number;
  firstDueDate: LocalDate;
  dueDates: LocalDate[];
  downPaymentInput: string;
  readOnly?: boolean;
  onChangeInstallmentCount: (count: number) => void;
  onChangeFirstDueDate: (date: LocalDate) => void;
  onChangeDueDate: (index: number, date: LocalDate) => void;
  onChangeDownPaymentInput: (value: string) => void;
}

const INSTALLMENT_COUNTS = [1, 2, 3, 4, 5, 6, 8, 10, 12] as const;

export function InstallmentEditor({
  totalCents,
  installmentCount,
  firstDueDate,
  dueDates,
  downPaymentInput,
  readOnly = false,
  onChangeInstallmentCount,
  onChangeFirstDueDate,
  onChangeDueDate,
  onChangeDownPaymentInput,
}: InstallmentEditorProps) {
  const trimmedDown = downPaymentInput.trim();
  const parsedDownCents = trimmedDown ? parseBRLToCents(trimmedDown) : toCents(0);

  let preview: PlannedInstallment[] = [];
  let previewError: string | null = null;

  if (totalCents <= 0) {
    previewError = "Adicione procedimentos e garanta valor líquido maior que zero para parcelar.";
  } else if (trimmedDown && parsedDownCents === null) {
    previewError = "Valor de entrada inválido. Use formato BRL (ex.: 200,00).";
  } else {
    try {
      preview = buildInstallments({
        total_cents: totalCents,
        installment_count: installmentCount,
        first_due_date: firstDueDate,
        due_dates: dueDates.length === installmentCount ? dueDates : undefined,
        down_payment_cents: parsedDownCents ?? toCents(0),
      });
    } catch (err) {
      previewError = err instanceof Error ? err.message : "Configuração de parcelas inválida.";
    }
  }

  const sumCents = preview.reduce((acc, item) => acc + item.amount_cents, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="inst-count">Parcelas</Label>
          <Select
            value={String(installmentCount)}
            onValueChange={(v) => onChangeInstallmentCount(Number(v))}
            disabled={readOnly}
          >
            <SelectTrigger id="inst-count">
              <SelectValue placeholder="Parcelas" />
            </SelectTrigger>
            <SelectContent>
              {INSTALLMENT_COUNTS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}x
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="inst-down-payment">Entrada (Parcela 1, opcional)</Label>
          <Input
            id="inst-down-payment"
            value={downPaymentInput}
            onChange={(e) => onChangeDownPaymentInput(e.target.value)}
            placeholder="0,00"
            disabled={readOnly}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="inst-first-due">1º vencimento</Label>
          <Input
            id="inst-first-due"
            type="date"
            value={firstDueDate}
            onChange={(e) => onChangeFirstDueDate(e.target.value as LocalDate)}
            disabled={readOnly}
          />
        </div>
      </div>

      {previewError ? (
        <Alert variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <AlertDescription>{previewError}</AlertDescription>
        </Alert>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Parcela</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.map((inst, index) => (
                <TableRow key={inst.installment_no}>
                  <TableCell className="text-sm font-medium text-text-strong">
                    {inst.installment_no}/{inst.installment_count}
                    {inst.is_down_payment && (
                      <span className="ml-2 rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-semibold text-primary-800">
                        Entrada
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {readOnly ? (
                      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatLocalDateBR(inst.due_date)}
                      </span>
                    ) : (
                      <Input
                        type="date"
                        aria-label={`Vencimento da parcela ${inst.installment_no}`}
                        value={inst.due_date}
                        onChange={(e) => onChangeDueDate(index, e.target.value as LocalDate)}
                        className="h-8 max-w-[165px]"
                      />
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm font-semibold text-text-strong">
                    {formatCentsToBRL(inst.amount_cents)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between border-t border-border bg-muted/30 px-4 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-success-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Prévia reconciliada ao centavo
            </span>
            <span className="font-mono font-semibold text-text-strong">
              Soma: {formatCentsToBRL(toCents(sumCents))}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
