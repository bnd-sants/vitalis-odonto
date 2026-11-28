import { useEffect, useState, type FormEvent } from "react";
import { Percent, Save } from "lucide-react";
import { formatISODateTimeBR } from "@/shared/lib/date";
import {
  useClinicFinancePolicyQuery,
  useUpdateClinicFinancePolicyMutation,
} from "@/features/settings/hooks/use-settings";
import {
  formatBpsToPercent,
  formatBpsToPercentInput,
  parsePercentToBps,
} from "@/features/settings/schemas/settings.schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function FinancePolicyTab() {
  const policyQuery = useClinicFinancePolicyQuery();
  const updatePolicy = useUpdateClinicFinancePolicyMutation();

  const [discountThresholdInput, setDiscountThresholdInput] = useState("10");
  const [pixMdrInput, setPixMdrInput] = useState("0");
  const [cardMdrInput, setCardMdrInput] = useState("3,5");
  const [cashMdrInput, setCashMdrInput] = useState("0");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (policyQuery.data) {
      setDiscountThresholdInput(
        formatBpsToPercentInput(policyQuery.data.discount_audit_threshold_bps),
      );
      setPixMdrInput(formatBpsToPercentInput(policyQuery.data.mdr_bps_by_method.pix));
      setCardMdrInput(formatBpsToPercentInput(policyQuery.data.mdr_bps_by_method.cartao));
      setCashMdrInput(formatBpsToPercentInput(policyQuery.data.mdr_bps_by_method.dinheiro));
    }
  }, [policyQuery.data]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const discountBps = parsePercentToBps(discountThresholdInput);
    const pixBps = parsePercentToBps(pixMdrInput);
    const cardBps = parsePercentToBps(cardMdrInput);
    const cashBps = parsePercentToBps(cashMdrInput);

    if (discountBps === null) {
      setFormError("Teto de auditoria de desconto inválido. Informe um percentual entre 0 e 100.");
      return;
    }
    if (pixBps === null || cardBps === null || cashBps === null) {
      setFormError("Informe taxas MDR válidas entre 0% e 100% (até 2 casas decimais).");
      return;
    }

    try {
      const updated = await updatePolicy.mutateAsync({
        discount_audit_threshold_bps: discountBps,
        mdr_bps_by_method: {
          pix: pixBps,
          cartao: cardBps,
          dinheiro: cashBps,
        },
      });
      setSuccessMessage(
        `Política financeira salva: teto de desconto ${formatBpsToPercent(updated.discount_audit_threshold_bps)}, MDR Cartão ${formatBpsToPercent(updated.mdr_bps_by_method.cartao)}.`,
      );
    } catch (error) {
      setFormError(extractErrorMessage(error, "Não foi possível salvar a política financeira."));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Percent className="h-5 w-5 text-primary" aria-hidden="true" />
          Política Financeira, Descontos e Taxas MDR
        </CardTitle>
        <CardDescription>
          Percentuais armazenados em basis points inteiros (<code>0..10000 bps</code>, sem ponto
          flutuante). As taxas MDR são deduzidas automaticamente na apuração líquida de comissões.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {policyQuery.isLoading ? (
          <p className="text-sm text-slate-500">Carregando política financeira...</p>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="max-w-2xl space-y-6">
            {formError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {formError}
              </div>
            ) : null}

            {successMessage ? (
              <div
                role="status"
                className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
              >
                {successMessage}
              </div>
            ) : null}

            <div className="space-y-2 rounded-lg border border-slate-200 p-4">
              <Label htmlFor="policy-discount-threshold">
                Teto de desconto sem justificativa obrigatória (%)
              </Label>
              <Input
                id="policy-discount-threshold"
                inputMode="decimal"
                value={discountThresholdInput}
                onChange={(event) => setDiscountThresholdInput(event.target.value)}
                placeholder="Ex.: 10"
              />
              <p className="text-xs text-slate-600">
                Orçamentos cujo desconto ultrapassar este teto exigem justificativa obrigatória e
                são destacados no Painel BI &amp; Auditoria de Descontos.
              </p>
            </div>

            <fieldset className="space-y-4 rounded-lg border border-slate-200 p-4">
              <legend className="px-1 text-sm font-medium text-slate-900">
                Taxas MDR por meio de pagamento (%)
              </legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="policy-mdr-pix">Taxa MDR PIX (%)</Label>
                  <Input
                    id="policy-mdr-pix"
                    inputMode="decimal"
                    value={pixMdrInput}
                    onChange={(event) => setPixMdrInput(event.target.value)}
                    placeholder="Ex.: 0"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="policy-mdr-cartao">Taxa MDR Cartão (%)</Label>
                  <Input
                    id="policy-mdr-cartao"
                    inputMode="decimal"
                    value={cardMdrInput}
                    onChange={(event) => setCardMdrInput(event.target.value)}
                    placeholder="Ex.: 3,5"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="policy-mdr-dinheiro">Taxa MDR Dinheiro (%)</Label>
                  <Input
                    id="policy-mdr-dinheiro"
                    inputMode="decimal"
                    value={cashMdrInput}
                    onChange={(event) => setCashMdrInput(event.target.value)}
                    placeholder="Ex.: 0"
                  />
                </div>
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {policyQuery.data
                  ? `Última atualização: ${formatISODateTimeBR(policyQuery.data.updated_at)}`
                  : ""}
              </p>
              <Button type="submit" disabled={updatePolicy.isPending}>
                <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Salvar política financeira
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
