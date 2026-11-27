import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { PaymentMethod, Transaction } from "@/shared/types/domain";
import { formatLocalDateBR } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import { PAYMENT_METHOD_LABELS } from "@/features/finance/lib/finance-rules";
import {
  useCancelTransactionMutation,
  useSettleTransactionMutation,
} from "@/features/finance/hooks/use-finance";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface SettleTransactionDialogProps {
  transaction: Transaction | null;
  patientName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettleTransactionDialog({
  transaction,
  patientName,
  open,
  onOpenChange,
}: SettleTransactionDialogProps) {
  const settleMutation = useSettleTransactionMutation();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [externalConfirmed, setExternalConfirmed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const needsExternalConfirm = paymentMethod === "pix" || paymentMethod === "cartao";

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPaymentMethod("pix");
      setExternalConfirmed(false);
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!transaction) {
      return;
    }
    setErrorMessage(null);

    if (needsExternalConfirm && !externalConfirmed) {
      setErrorMessage(
        "PIX e cartão exigem confirmação externa de recebimento antes de efetuar a baixa.",
      );
      return;
    }

    try {
      await settleMutation.mutateAsync({
        transactionId: transaction.id,
        input: { payment_method: paymentMethod },
      });
      toast.success("Baixa integral registrada no fluxo de caixa.");
      handleOpenChange(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao registrar baixa financeira.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Confirmar baixa integral</DialogTitle>
          <DialogDescription>
            Na v1 a baixa é sempre integral (sem pagamento parcial) e não altera o status clínico do
            plano de tratamento.
          </DialogDescription>
        </DialogHeader>

        {transaction && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <p className="font-medium text-text-strong">{transaction.description}</p>
              {patientName && (
                <p className="text-xs text-muted-foreground">Paciente: {patientName}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Vencimento: {formatLocalDateBR(transaction.due_date)}
              </p>
              <p className="pt-1 font-mono text-base font-bold text-text-strong">
                Valor integral: {formatCentsToBRL(transaction.amount_cents)}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settle-payment-method">Meio de pagamento</Label>
              <Select
                value={paymentMethod}
                onValueChange={(value) => {
                  setPaymentMethod(value as PaymentMethod);
                  setExternalConfirmed(false);
                }}
              >
                <SelectTrigger id="settle-payment-method" aria-label="Meio de pagamento">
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
              <div className="flex items-start gap-2 rounded-lg border border-border p-3">
                <Checkbox
                  id="settle-external-confirm"
                  checked={externalConfirmed}
                  onCheckedChange={(checked) => setExternalConfirmed(checked === true)}
                />
                <Label
                  htmlFor="settle-external-confirm"
                  className="cursor-pointer text-xs leading-snug text-text-strong"
                >
                  Confirmo o comprovante externo via {PAYMENT_METHOD_LABELS[paymentMethod]} (sem
                  gateway integrado).
                </Label>
              </div>
            )}

            {errorMessage && (
              <p className="rounded-md bg-destructive-50 px-3 py-2 text-xs text-destructive-700">
                {errorMessage}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={settleMutation.isPending}>
                Confirmar baixa integral
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface CancelTransactionDialogProps {
  transaction: Transaction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CancelTransactionDialog({
  transaction,
  open,
  onOpenChange,
}: CancelTransactionDialogProps) {
  const cancelMutation = useCancelTransactionMutation();
  const [reason, setReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setReason("");
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!transaction) {
      return;
    }
    setErrorMessage(null);

    if (reason.trim().length < 5) {
      setErrorMessage("Informe o motivo do cancelamento (mínimo 5 caracteres).");
      return;
    }

    try {
      await cancelMutation.mutateAsync({
        transactionId: transaction.id,
        input: { cancel_reason: reason.trim() },
      });
      toast.success("Lançamento cancelado preservando histórico e auditoria.");
      handleOpenChange(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao cancelar lançamento.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancelar lançamento financeiro</DialogTitle>
          <DialogDescription>
            Sem exclusão física: o registro original é mantido na aba de auditoria com data e motivo
            do cancelamento.
          </DialogDescription>
        </DialogHeader>

        {transaction && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <p className="font-semibold text-text-strong">{transaction.description}</p>
              <p className="text-muted-foreground">
                Valor:{" "}
                <span className="font-mono">{formatCentsToBRL(transaction.amount_cents)}</span>
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cancel-tx-reason">Motivo do cancelamento</Label>
              <Textarea
                id="cancel-tx-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Ex.: Lançamento duplicado por erro operacional da recepção."
                required
              />
            </div>

            {errorMessage && (
              <p className="rounded-md bg-destructive-50 px-3 py-2 text-xs text-destructive-700">
                {errorMessage}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Voltar
              </Button>
              <Button type="submit" variant="destructive" disabled={cancelMutation.isPending}>
                Confirmar cancelamento
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
