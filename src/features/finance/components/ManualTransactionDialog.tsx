import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { LocalDate, Patient, PaymentMethod, TransactionKind } from "@/shared/types/domain";
import { getTodayLocalDate, isValidLocalDate } from "@/shared/lib/date";
import { parseBRLToCents } from "@/shared/lib/money";
import {
  MANUAL_EXPENSE_CATEGORIES,
  MANUAL_INCOME_CATEGORIES,
  PAYMENT_METHOD_LABELS,
} from "@/features/finance/lib/finance-rules";
import { useCreateManualTransactionMutation } from "@/features/finance/hooks/use-finance";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

interface ManualTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patients: readonly Patient[];
  defaultDueDate?: LocalDate;
}

const NO_PATIENT_VALUE = "none";

export function ManualTransactionDialog({
  open,
  onOpenChange,
  patients,
  defaultDueDate,
}: ManualTransactionDialogProps) {
  const createMutation = useCreateManualTransactionMutation();

  const [kind, setKind] = useState<TransactionKind>("despesa");
  const [category, setCategory] = useState<string>(MANUAL_EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [dueDate, setDueDate] = useState<string>(defaultDueDate ?? getTodayLocalDate());
  const [patientId, setPatientId] = useState<string>(NO_PATIENT_VALUE);
  const [markAsPaid, setMarkAsPaid] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [externalConfirmed, setExternalConfirmed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const categories = kind === "receita" ? MANUAL_INCOME_CATEGORIES : MANUAL_EXPENSE_CATEGORIES;
  const needsExternalConfirm =
    markAsPaid && (paymentMethod === "pix" || paymentMethod === "cartao");

  const resetForm = () => {
    setKind("despesa");
    setCategory(MANUAL_EXPENSE_CATEGORIES[0]);
    setDescription("");
    setAmountInput("");
    setDueDate(defaultDueDate ?? getTodayLocalDate());
    setPatientId(NO_PATIENT_VALUE);
    setMarkAsPaid(false);
    setPaymentMethod("pix");
    setExternalConfirmed(false);
    setErrorMessage(null);
  };

  const handleKindChange = (nextKind: TransactionKind) => {
    setKind(nextKind);
    setCategory(
      nextKind === "receita" ? MANUAL_INCOME_CATEGORIES[0] : MANUAL_EXPENSE_CATEGORIES[0],
    );
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsedCents = parseBRLToCents(amountInput);
    if (parsedCents === null || parsedCents <= 0) {
      setErrorMessage("Informe um valor válido em reais maior que zero (ex.: 150,00).");
      return;
    }
    if (!isValidLocalDate(dueDate)) {
      setErrorMessage("Informe uma data de vencimento válida.");
      return;
    }
    if (needsExternalConfirm && !externalConfirmed) {
      setErrorMessage(
        "Confirme a verificação externa do comprovante PIX ou cartão antes de marcar como pago.",
      );
      return;
    }

    try {
      await createMutation.mutateAsync({
        kind,
        category,
        description,
        amount_cents: parsedCents,
        due_date: dueDate,
        patient_id: patientId === NO_PATIENT_VALUE ? undefined : patientId,
        mark_as_paid: markAsPaid,
        payment_method: markAsPaid ? paymentMethod : undefined,
      });

      toast.success(
        markAsPaid
          ? "Lançamento manual registrado no caixa realizado."
          : "Lançamento pendente registrado com sucesso.",
      );
      resetForm();
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao registrar lançamento.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo lançamento manual</DialogTitle>
          <DialogDescription>
            Registre entradas avulsas ou despesas da clínica em centavos. Lançamentos pendentes não
            entram no caixa realizado até receberem baixa integral.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-tx-kind">Tipo de lançamento</Label>
              <Select value={kind} onValueChange={(v) => handleKindChange(v as TransactionKind)}>
                <SelectTrigger id="manual-tx-kind" aria-label="Tipo de lançamento">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="despesa">Saída (Despesa)</SelectItem>
                  <SelectItem value="receita">Entrada (Receita)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-tx-category">Categoria</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="manual-tx-category" aria-label="Categoria">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-tx-description">Descrição</Label>
            <Input
              id="manual-tx-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Compra de resina composta ou atendimento avulso"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-tx-amount">Valor (R$)</Label>
              <Input
                id="manual-tx-amount"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Ex.: 180,50"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-tx-due-date">Data de vencimento</Label>
              <Input
                id="manual-tx-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-tx-patient">Paciente (opcional para despesas avulsas)</Label>
            <Select value={patientId} onValueChange={setPatientId}>
              <SelectTrigger id="manual-tx-patient" aria-label="Paciente vinculado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PATIENT_VALUE}>Sem vínculo com paciente</SelectItem>
                {patients.map((patient) => (
                  <SelectItem key={patient.id} value={patient.id}>
                    {patient.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="manual-tx-mark-paid"
                checked={markAsPaid}
                onCheckedChange={(checked) => {
                  const next = checked === true;
                  setMarkAsPaid(next);
                  if (!next) {
                    setExternalConfirmed(false);
                  }
                }}
              />
              <Label htmlFor="manual-tx-mark-paid" className="cursor-pointer font-medium">
                Registrar como já pago/recebido no caixa
              </Label>
            </div>

            {markAsPaid && (
              <div className="space-y-3 border-t border-border/70 pt-3">
                <div className="space-y-1.5">
                  <Label htmlFor="manual-tx-payment-method">Meio de pagamento</Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(v) => {
                      setPaymentMethod(v as PaymentMethod);
                      setExternalConfirmed(false);
                    }}
                  >
                    <SelectTrigger id="manual-tx-payment-method" aria-label="Meio de pagamento">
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

                {needsExternalConfirm && (
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="manual-tx-external-confirm"
                      checked={externalConfirmed}
                      onCheckedChange={(checked) => setExternalConfirmed(checked === true)}
                    />
                    <Label
                      htmlFor="manual-tx-external-confirm"
                      className="cursor-pointer text-xs leading-snug text-muted-foreground"
                    >
                      Confirmo que o comprovante externo de {PAYMENT_METHOD_LABELS[paymentMethod]}{" "}
                      já foi conferido (sem gateway na v1).
                    </Label>
                  </div>
                )}
              </div>
            )}
          </div>

          {errorMessage && (
            <p className="rounded-md bg-destructive-50 px-3 py-2 text-xs text-destructive-700">
              {errorMessage}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Salvar lançamento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
