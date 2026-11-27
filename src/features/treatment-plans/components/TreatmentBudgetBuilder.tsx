import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  CopyPlus,
  Lock,
  Play,
  Plus,
  Printer,
  Save,
  Trash2,
  Ban,
} from "lucide-react";
import { toast } from "sonner";
import {
  isToothFDI,
  type Cents,
  type LocalDate,
  type Patient,
  type ToothCondition,
  type ToothFDI,
  type ToothFace,
  type TreatmentItem,
} from "@/shared/types/domain";
import { formatISODateTimeBR, formatLocalDateBR, getTodayLocalDate } from "@/shared/lib/date";
import { formatCentsToBRL, parseBRLToCents, toCents } from "@/shared/lib/money";
import { DEMO_USERS, hasPermission, useSessionQuery } from "@/features/auth";
import { useEvolutionsQuery } from "@/features/clinical";
import {
  FaceSelector,
  resolveFaceLabel,
  usePreliminaryPlanItemsQuery,
  type PreliminaryPlanItem,
} from "@/features/odontogram";
import {
  PROCEDURE_CATALOG,
  findProcedureByCode,
  suggestProcedureForCondition,
} from "@/features/treatment-plans/lib/procedure-catalog";
import {
  addMonthsToLocalDate,
  calculateTotals,
  canEditPlan,
  canTransitionItemStatus,
} from "@/features/treatment-plans/lib/budget-rules";
import type { TreatmentPlanWithDetails } from "@/features/treatment-plans/api/treatment-plans.repository";
import {
  useApprovePlanMutation,
  useCreateRevisionDraftMutation,
  useUpdateDraftPlanMutation,
  useUpdateTreatmentItemStatusMutation,
} from "@/features/treatment-plans/hooks/use-treatment-plans";
import { InstallmentEditor } from "@/features/treatment-plans/components/InstallmentEditor";
import { StatusPill } from "@/shared/components/StatusPill";
import { ConfirmDialog } from "@/shared/components/ConfirmDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DraftItemRow {
  rowKey: string;
  id?: string;
  odontogram_record_id?: string;
  procedure_code: string;
  procedure_name: string;
  tooth_fdi?: ToothFDI;
  faces: ToothFace[];
  quantity: number;
  unit_price_input: string;
}

interface TreatmentBudgetBuilderProps {
  details: TreatmentPlanWithDetails;
  patient: Patient;
}

function centsToPlainInput(cents: Cents): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole},${frac}`;
}

function suggestCompletionOdontogramState(item: TreatmentItem): ToothCondition {
  const code = item.procedure_code.toUpperCase();
  if (code.startsWith("ENDO")) return "canal_endodontia";
  if (code.startsWith("EXO")) return "ausente";
  if (code.startsWith("IMPL")) return "implante";
  if (item.faces.length > 0 || code.startsWith("REST") || code.startsWith("COROA")) {
    return "restaurado";
  }
  return "higido";
}

function makeRowKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `row-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function toDraftRows(items: readonly TreatmentItem[]): DraftItemRow[] {
  return items.map((item) => ({
    rowKey: item.id,
    id: item.id,
    odontogram_record_id: item.odontogram_record_id,
    procedure_code: item.procedure_code,
    procedure_name: item.procedure_name,
    tooth_fdi: item.tooth_fdi,
    faces: [...item.faces],
    quantity: item.quantity,
    unit_price_input: centsToPlainInput(item.unit_price_cents),
  }));
}

export function TreatmentBudgetBuilder({ details, patient }: TreatmentBudgetBuilderProps) {
  const navigate = useNavigate();
  const { data: session } = useSessionQuery();
  const canWrite = hasPermission(session?.user, "plans:write");
  const isDraft = canEditPlan(details.plan.status);
  const canEditDraft = canWrite && isDraft;

  const { data: preliminaryItems = [] } = usePreliminaryPlanItemsQuery(patient.id);
  const { data: evolutions = [] } = useEvolutionsQuery(canWrite ? patient.id : undefined);

  const updateDraftMutation = useUpdateDraftPlanMutation(details.plan.id);
  const approveMutation = useApprovePlanMutation(details.plan.id);
  const revisionMutation = useCreateRevisionDraftMutation();
  const itemStatusMutation = useUpdateTreatmentItemStatusMutation(details.plan.id);

  const [draftItems, setDraftItems] = useState<DraftItemRow[]>(() => toDraftRows(details.items));
  const [discountInput, setDiscountInput] = useState(() =>
    centsToPlainInput(details.plan.discount_cents),
  );
  const [validUntil, setValidUntil] = useState(details.plan.valid_until ?? "");
  const [builderError, setBuilderError] = useState<string | null>(null);

  // Add item form state
  const [selectedCatalogCode, setSelectedCatalogCode] = useState<string>(PROCEDURE_CATALOG[0].code);
  const [manualCode, setManualCode] = useState("PROC-MAN");
  const [manualName, setManualName] = useState("");
  const [newToothInput, setNewToothInput] = useState("");
  const [newFaces, setNewFaces] = useState<ToothFace[]>([]);
  const [newQuantity, setNewQuantity] = useState("1");
  const [newPriceInput, setNewPriceInput] = useState(() =>
    centsToPlainInput(PROCEDURE_CATALOG[0].default_price_cents),
  );

  // Installment state
  const [installmentCount, setInstallmentCount] = useState(1);
  const [firstDueDate, setFirstDueDate] = useState<LocalDate>(() =>
    addMonthsToLocalDate(getTodayLocalDate(), 0),
  );
  const [dueDates, setDueDates] = useState<LocalDate[]>(() => [
    addMonthsToLocalDate(getTodayLocalDate(), 0),
  ]);
  const [downPaymentInput, setDownPaymentInput] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeRowKey());

  // Complete / cancel item dialogs
  const [completeTargetItem, setCompleteTargetItem] = useState<TreatmentItem | null>(null);
  const [selectedEvolutionId, setSelectedEvolutionId] = useState("");
  const [updateOdontogramOnComplete, setUpdateOdontogramOnComplete] = useState(true);
  const [completionOdontogramState, setCompletionOdontogramState] =
    useState<ToothCondition>("restaurado");
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [cancelTargetItem, setCancelTargetItem] = useState<TreatmentItem | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const prevCompleteOpenRef = useRef(false);

  useLayoutEffect(() => {
    const isOpen = completeTargetItem !== null;
    if (isOpen && !prevCompleteOpenRef.current && typeof document !== "undefined") {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    prevCompleteOpenRef.current = isOpen;
  }, [completeTargetItem]);

  useEffect(() => {
    setDraftItems(toDraftRows(details.items));
    setDiscountInput(centsToPlainInput(details.plan.discount_cents));
    setValidUntil(details.plan.valid_until ?? "");
    setBuilderError(null);
  }, [
    details.plan.id,
    details.plan.updated_at,
    details.items,
    details.plan.discount_cents,
    details.plan.valid_until,
  ]);

  useEffect(() => {
    setIdempotencyKey(makeRowKey());
  }, [details.plan.id]);

  const syncDueDatesForCount = (count: number, baseFirstDate: LocalDate) => {
    setDueDates(
      Array.from({ length: count }, (_, idx) => addMonthsToLocalDate(baseFirstDate, idx)),
    );
  };

  const handleInstallmentCountChange = (nextCount: number) => {
    setInstallmentCount(nextCount);
    syncDueDatesForCount(nextCount, firstDueDate);
  };

  const handleFirstDueDateChange = (nextDate: LocalDate) => {
    setFirstDueDate(nextDate);
    syncDueDatesForCount(installmentCount, nextDate);
  };

  const handleSingleDueDateChange = (index: number, nextDate: LocalDate) => {
    setDueDates((prev) => {
      const copy = [...prev];
      copy[index] = nextDate;
      return copy;
    });
    if (index === 0) {
      setFirstDueDate(nextDate);
    }
  };

  const unimportedPreliminaryItems = useMemo(() => {
    const linkedRecordIds = new Set(
      draftItems.map((i) => i.odontogram_record_id).filter((v): v is string => Boolean(v)),
    );
    return preliminaryItems.filter(
      (item) => !item.odontogram_record_id || !linkedRecordIds.has(item.odontogram_record_id),
    );
  }, [preliminaryItems, draftItems]);

  const draftComputation = useMemo(() => {
    if (!isDraft) {
      return {
        subtotal_cents: details.plan.subtotal_cents,
        discount_cents: details.plan.discount_cents,
        total_cents: details.plan.total_cents,
        error: null as string | null,
      };
    }

    const parsedDiscount = discountInput.trim() ? parseBRLToCents(discountInput) : toCents(0);
    if (parsedDiscount === null) {
      return {
        subtotal_cents: toCents(0),
        discount_cents: toCents(0),
        total_cents: toCents(0),
        error: "Valor de desconto inválido. Use formato BRL (ex.: 50,00).",
      };
    }

    const priced: Array<{ quantity: number; unit_price_cents: Cents }> = [];
    for (const row of draftItems) {
      const priceCents = parseBRLToCents(row.unit_price_input);
      if (priceCents === null) {
        return {
          subtotal_cents: toCents(0),
          discount_cents: parsedDiscount,
          total_cents: toCents(0),
          error: `Preço inválido no procedimento "${row.procedure_name}".`,
        };
      }
      if (!Number.isInteger(row.quantity) || row.quantity <= 0) {
        return {
          subtotal_cents: toCents(0),
          discount_cents: parsedDiscount,
          total_cents: toCents(0),
          error: `Quantidade inválida no procedimento "${row.procedure_name}".`,
        };
      }
      priced.push({ quantity: row.quantity, unit_price_cents: priceCents });
    }

    try {
      const totals = calculateTotals(priced, parsedDiscount);
      return { ...totals, error: null as string | null };
    } catch (err) {
      return {
        subtotal_cents: toCents(0),
        discount_cents: parsedDiscount,
        total_cents: toCents(0),
        error: err instanceof Error ? err.message : "Erro ao calcular totais.",
      };
    }
  }, [isDraft, details.plan, draftItems, discountInput]);

  const handleCatalogChange = (value: string) => {
    setSelectedCatalogCode(value);
    if (value !== "MANUAL") {
      const proc = findProcedureByCode(value);
      if (proc) {
        setNewPriceInput(centsToPlainInput(proc.default_price_cents));
        if (!proc.requires_tooth) {
          setNewToothInput("");
          setNewFaces([]);
        }
      }
    }
  };

  const handleImportPreliminary = (itemsToImport: readonly PreliminaryPlanItem[]) => {
    const newRows: DraftItemRow[] = itemsToImport.map((item) => {
      const suggested = suggestProcedureForCondition(item.source_state);
      return {
        rowKey: makeRowKey(),
        odontogram_record_id: item.odontogram_record_id,
        procedure_code: suggested.code,
        procedure_name: item.procedure_label,
        tooth_fdi: item.tooth_fdi,
        faces: [...item.faces],
        quantity: 1,
        unit_price_input: centsToPlainInput(suggested.default_price_cents),
      };
    });
    setDraftItems((prev) => [...prev, ...newRows]);
    setBuilderError(null);
    toast.success(`${newRows.length} item(ns) importado(s) do odontograma para o rascunho.`);
  };

  const handleAddCustomOrCatalogItem = () => {
    setBuilderError(null);
    const isManual = selectedCatalogCode === "MANUAL";
    const proc = isManual ? null : findProcedureByCode(selectedCatalogCode);
    const code = isManual ? manualCode.trim() : (proc?.code ?? "");
    const name = isManual ? manualName.trim() : (proc?.name ?? "");

    if (!code || name.length < 2) {
      setBuilderError("Informe código e nome do procedimento.");
      return;
    }

    const trimmedTooth = newToothInput.trim();
    if (proc?.requires_tooth && !trimmedTooth) {
      setBuilderError("Este procedimento exige informar o número FDI do dente.");
      return;
    }
    if (trimmedTooth && !isToothFDI(trimmedTooth)) {
      setBuilderError("Código FDI do dente inválido (use 11–48 ou 51–85).");
      return;
    }

    const validTooth = trimmedTooth && isToothFDI(trimmedTooth) ? trimmedTooth : undefined;
    if (proc?.requires_faces && validTooth && newFaces.length === 0) {
      setBuilderError("Este procedimento exige selecionar ao menos uma face.");
      return;
    }

    const qty = Number(newQuantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      setBuilderError("A quantidade deve ser um número inteiro maior que zero.");
      return;
    }

    const priceCents = parseBRLToCents(newPriceInput);
    if (priceCents === null) {
      setBuilderError("Preço unitário inválido. Use formato BRL (ex.: 220,00).");
      return;
    }

    setDraftItems((prev) => [
      ...prev,
      {
        rowKey: makeRowKey(),
        procedure_code: code,
        procedure_name: name,
        tooth_fdi: validTooth,
        faces: validTooth ? [...newFaces] : [],
        quantity: qty,
        unit_price_input: centsToPlainInput(priceCents),
      },
    ]);

    if (isManual) {
      setManualName("");
    }
    setNewToothInput("");
    setNewFaces([]);
    setNewQuantity("1");
  };

  const buildDraftPayload = () => {
    if (draftComputation.error) {
      throw new Error(draftComputation.error);
    }
    const discountCents = discountInput.trim() ? parseBRLToCents(discountInput) : toCents(0);
    if (discountCents === null) {
      throw new Error("Desconto inválido.");
    }

    return {
      items: draftItems.map((row) => {
        const priceCents = parseBRLToCents(row.unit_price_input);
        if (priceCents === null) {
          throw new Error(`Preço inválido em "${row.procedure_name}".`);
        }
        return {
          id: row.id,
          odontogram_record_id: row.odontogram_record_id,
          procedure_code: row.procedure_code,
          procedure_name: row.procedure_name,
          tooth_fdi: row.tooth_fdi,
          faces: row.faces,
          quantity: row.quantity,
          unit_price_cents: priceCents,
        };
      }),
      discount_cents: discountCents,
      valid_until: validUntil || undefined,
    };
  };

  const handleSaveDraft = async () => {
    setBuilderError(null);
    try {
      const payload = buildDraftPayload();
      await updateDraftMutation.mutateAsync(payload);
      toast.success("Rascunho do orçamento salvo.");
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : "Não foi possível salvar o rascunho.");
    }
  };

  const handleApprovePlan = async () => {
    setBuilderError(null);
    try {
      const payload = buildDraftPayload();
      await updateDraftMutation.mutateAsync(payload);

      const trimmedDown = downPaymentInput.trim();
      const downPaymentCents = trimmedDown ? parseBRLToCents(trimmedDown) : toCents(0);
      if (trimmedDown && downPaymentCents === null) {
        throw new Error("Valor de entrada inválido.");
      }

      await approveMutation.mutateAsync({
        installment_count: installmentCount,
        first_due_date: firstDueDate,
        due_dates: dueDates.length === installmentCount ? dueDates : undefined,
        down_payment_cents: downPaymentCents ?? toCents(0),
        idempotency_key: idempotencyKey,
      });

      toast.success("Orçamento aprovado e parcelas geradas com sucesso.");
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : "Não foi possível aprovar o plano.");
    }
  };

  const handleCreateRevision = async () => {
    setBuilderError(null);
    try {
      const revision = await revisionMutation.mutateAsync(details.plan.id);
      toast.success("Nova revisão em rascunho criada.");
      navigate(`/pacientes/${patient.id}/planos/${revision.plan.id}`);
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : "Erro ao criar revisão.");
    }
  };

  const handleStartItem = async (item: TreatmentItem) => {
    setBuilderError(null);
    try {
      await itemStatusMutation.mutateAsync({
        itemId: item.id,
        input: { status: "em_execucao" },
      });
      toast.success(`Item "${item.procedure_name}" marcado como em execução.`);
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : "Erro ao atualizar item.");
    }
  };

  const handleConfirmCompleteItem = async () => {
    if (!completeTargetItem) return;
    setCompleteError(null);
    if (!selectedEvolutionId) {
      setCompleteError("Selecione uma evolução clínica SOAP para comprovar a conclusão.");
      return;
    }

    try {
      await itemStatusMutation.mutateAsync({
        itemId: completeTargetItem.id,
        input: {
          status: "concluido",
          clinical_evolution_id: selectedEvolutionId,
          odontogram_update_state:
            completeTargetItem.tooth_fdi && updateOdontogramOnComplete
              ? completionOdontogramState
              : undefined,
        },
      });
      setCompleteTargetItem(null);
      setSelectedEvolutionId("");
      toast.success("Procedimento concluído e vinculado à evolução SOAP.");
    } catch (err) {
      setCompleteError(err instanceof Error ? err.message : "Erro ao concluir procedimento.");
    }
  };

  const handleConfirmCancelItem = async () => {
    if (!cancelTargetItem) return;
    const item = cancelTargetItem;
    setCancelTargetItem(null);
    try {
      await itemStatusMutation.mutateAsync({
        itemId: item.id,
        input: { status: "cancelado" },
      });
      toast.success("Item cancelado preservando histórico.");
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : "Erro ao cancelar item.");
    }
  };

  const dentist = DEMO_USERS.find((u) => u.id === details.plan.dentist_id);
  const approver = details.plan.approved_by
    ? DEMO_USERS.find((u) => u.id === details.plan.approved_by)
    : undefined;

  const formatFaces = (tooth: ToothFDI | undefined, faces: readonly ToothFace[]) => {
    if (!tooth) return "Geral / Arcada";
    if (faces.length === 0) return `Dente ${tooth} (inteiro)`;
    return `Dente ${tooth} (${faces.map((f) => resolveFaceLabel(tooth, f).code).join(", ")})`;
  };

  const isBusy =
    updateDraftMutation.isPending ||
    approveMutation.isPending ||
    revisionMutation.isPending ||
    itemStatusMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-xl font-semibold text-text-strong">
              Orçamento / Plano de Tratamento
            </h2>
            <StatusPill status={details.plan.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            Responsável técnico: {dentist?.full_name ?? "Dentista"}
            {dentist?.cro ? ` (${dentist.cro})` : ""} · Criado em{" "}
            {formatISODateTimeBR(details.plan.created_at)}
            {details.plan.approved_at
              ? ` · Aprovado em ${formatISODateTimeBR(details.plan.approved_at)}${approver ? ` por ${approver.full_name}` : ""}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/pacientes/${patient.id}/planos`}>Todos os planos</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to={`/orcamentos/${details.plan.id}/imprimir`}>
              <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Imprimir orçamento (A4)
            </Link>
          </Button>
          {!isDraft && canWrite && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isBusy}
              onClick={handleCreateRevision}
            >
              <CopyPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Nova revisão (rascunho)
            </Button>
          )}
        </div>
      </div>

      {!isDraft && (
        <Alert className="border-primary/30 bg-primary-50/70 text-primary-800">
          <Lock className="h-4 w-4" aria-hidden="true" />
          <AlertDescription className="text-xs">
            Este plano foi aprovado e teve valores, desconto e parcelas congelados. Para alterar o
            orçamento, clique em <strong>Nova revisão (rascunho)</strong>.
          </AlertDescription>
        </Alert>
      )}

      {canEditDraft && unimportedPreliminaryItems.length > 0 && (
        <Alert className="border-warning/40 bg-warning-50/70 text-warning-700">
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              Há <strong>{unimportedPreliminaryItems.length}</strong> item(ns) enviado(s) pelo
              Odontograma aguardando importação para este rascunho.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleImportPreliminary(unimportedPreliminaryItems)}
            >
              Importar itens do odontograma
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Tabela de itens */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Procedimentos do Plano</CardTitle>
          <CardDescription>
            {isDraft
              ? "Edite quantidades e valores em BRL antes de aprovar. Aprovado não aceita edição."
              : "Acompanhamento de execução clínica. Concluir item exige evolução SOAP vinculada."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isDraft ? (
            draftItems.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Nenhum procedimento adicionado ainda. Selecione no catálogo abaixo ou importe do
                odontograma.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Procedimento</TableHead>
                      <TableHead>Dente / Faces</TableHead>
                      <TableHead className="w-24">Qtd.</TableHead>
                      <TableHead className="w-36">Unitário (R$)</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                      {canEditDraft && <TableHead className="w-14" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {draftItems.map((row, idx) => {
                      const unitCents = parseBRLToCents(row.unit_price_input);
                      const lineTotal =
                        unitCents !== null && Number.isInteger(row.quantity) && row.quantity > 0
                          ? toCents(unitCents * row.quantity)
                          : null;

                      return (
                        <TableRow key={row.rowKey}>
                          <TableCell>
                            <div className="font-medium text-text-strong">{row.procedure_name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {row.procedure_code}
                              {row.odontogram_record_id ? " · Vínculo odontograma" : ""}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatFaces(row.tooth_fdi, row.faces)}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={1}
                              step={1}
                              aria-label={`Quantidade de ${row.procedure_name}`}
                              value={row.quantity}
                              disabled={!canEditDraft}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftItems((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, quantity: val } : item,
                                  ),
                                );
                              }}
                              className="h-8"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              aria-label={`Preço unitário de ${row.procedure_name}`}
                              value={row.unit_price_input}
                              disabled={!canEditDraft}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftItems((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, unit_price_input: val } : item,
                                  ),
                                );
                              }}
                              className="h-8 font-mono"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm font-medium text-text-strong">
                            {lineTotal !== null ? formatCentsToBRL(lineTotal) : "—"}
                          </TableCell>
                          {canEditDraft && (
                            <TableCell>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Remover ${row.procedure_name}`}
                                onClick={() =>
                                  setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Procedimento</TableHead>
                    <TableHead>Dente / Faces</TableHead>
                    <TableHead>Qtd.</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Status</TableHead>
                    {canWrite && <TableHead className="text-right">Execução</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {details.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-medium text-text-strong">{item.procedure_name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {item.procedure_code}
                          {item.completed_at
                            ? ` · Concluído em ${formatISODateTimeBR(item.completed_at)}`
                            : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatFaces(item.tooth_fdi, item.faces)}
                      </TableCell>
                      <TableCell className="text-sm">{item.quantity}</TableCell>
                      <TableCell className="text-right font-mono text-sm font-medium">
                        {formatCentsToBRL(toCents(item.quantity * item.unit_price_cents))}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={item.status} />
                      </TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {canTransitionItemStatus(item.status, "em_execucao") && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => handleStartItem(item)}
                              >
                                <Play className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                Iniciar
                              </Button>
                            )}
                            {canTransitionItemStatus(item.status, "concluido") && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => {
                                  setCompleteError(null);
                                  setSelectedEvolutionId(evolutions[0]?.id ?? "");
                                  const suggestedState = suggestCompletionOdontogramState(item);
                                  setUpdateOdontogramOnComplete(Boolean(item.tooth_fdi));
                                  setCompletionOdontogramState(suggestedState);
                                  setCompleteTargetItem(item);
                                }}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                Concluir
                              </Button>
                            )}
                            {canTransitionItemStatus(item.status, "cancelado") && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => setCancelTargetItem(item)}
                              >
                                <Ban
                                  className="mr-1 h-3.5 w-3.5 text-destructive"
                                  aria-hidden="true"
                                />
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
            </div>
          )}

          {/* Adicionar novo procedimento ao rascunho */}
          {canEditDraft && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Adicionar procedimento do catálogo ou manual
              </h3>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="budget-proc-select">Procedimento</Label>
                  <Select value={selectedCatalogCode} onValueChange={handleCatalogChange}>
                    <SelectTrigger id="budget-proc-select">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {PROCEDURE_CATALOG.map((proc) => (
                        <SelectItem key={proc.code} value={proc.code}>
                          {proc.name} ({formatCentsToBRL(proc.default_price_cents)})
                        </SelectItem>
                      ))}
                      <SelectItem value="MANUAL">Outro (entrada manual)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="budget-new-qty">Quantidade</Label>
                  <Input
                    id="budget-new-qty"
                    type="number"
                    min={1}
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="budget-new-price">Valor unitário (R$)</Label>
                  <Input
                    id="budget-new-price"
                    value={newPriceInput}
                    onChange={(e) => setNewPriceInput(e.target.value)}
                    placeholder="220,00"
                  />
                </div>
              </div>

              {selectedCatalogCode === "MANUAL" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="budget-manual-code">Código interno</Label>
                    <Input
                      id="budget-manual-code"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="budget-manual-name">Descrição do procedimento *</Label>
                    <Input
                      id="budget-manual-name"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="Ex.: Faceta em resina..."
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                <div className="space-y-1">
                  <Label htmlFor="budget-new-tooth">Dente FDI (opcional)</Label>
                  <Input
                    id="budget-new-tooth"
                    value={newToothInput}
                    onChange={(e) => {
                      setNewToothInput(e.target.value);
                      if (!isToothFDI(e.target.value.trim())) {
                        setNewFaces([]);
                      }
                    }}
                    placeholder="Ex.: 16 ou 55"
                  />
                </div>

                {isToothFDI(newToothInput.trim()) && (
                  <FaceSelector
                    toothFdi={newToothInput.trim() as ToothFDI}
                    selectedFaces={newFaces}
                    onToggleFace={(face) =>
                      setNewFaces((prev) =>
                        prev.includes(face) ? prev.filter((f) => f !== face) : [...prev, face],
                      )
                    }
                  />
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddCustomOrCatalogItem}
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Adicionar item ao orçamento
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Resumo financeiro e Parcelamento */}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Parcelamento (Entrada = Parcela 1)</CardTitle>
            <CardDescription>
              {isDraft
                ? "Simule o parcelamento. A aprovação congela os valores e gera parcelas pendentes atomicamente."
                : "Parcelas pendentes geradas na aprovação do plano."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isDraft ? (
              <InstallmentEditor
                totalCents={draftComputation.total_cents}
                installmentCount={installmentCount}
                firstDueDate={firstDueDate}
                dueDates={dueDates}
                downPaymentInput={downPaymentInput}
                readOnly={!canEditDraft}
                onChangeInstallmentCount={handleInstallmentCountChange}
                onChangeFirstDueDate={handleFirstDueDateChange}
                onChangeDueDate={handleSingleDueDateChange}
                onChangeDownPaymentInput={setDownPaymentInput}
              />
            ) : (
              <div className="space-y-3">
                <div className="overflow-hidden rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Parcela</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {details.transactions.map((tx) => (
                        <TableRow key={tx.id}>
                          <TableCell className="text-sm font-medium">
                            {tx.installment_no}/{tx.installment_count}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatLocalDateBR(tx.due_date)}
                          </TableCell>
                          <TableCell>
                            <StatusPill status={tx.status} />
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm font-semibold">
                            {formatCentsToBRL(tx.amount_cents)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  Pagamento das parcelas é registrado no módulo Financeiro e não altera o status
                  clínico do tratamento.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Totais do Orçamento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="budget-valid-until">Validade do orçamento</Label>
              <Input
                id="budget-valid-until"
                type="date"
                value={validUntil}
                disabled={!canEditDraft}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="budget-discount">Desconto (R$)</Label>
              <Input
                id="budget-discount"
                value={discountInput}
                disabled={!canEditDraft}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal:</span>
                <span className="font-mono font-medium">
                  {formatCentsToBRL(draftComputation.subtotal_cents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Desconto:</span>
                <span className="font-mono">
                  -{formatCentsToBRL(draftComputation.discount_cents)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-text-strong">
                <span>Total líquido:</span>
                <span className="font-mono">{formatCentsToBRL(draftComputation.total_cents)}</span>
              </div>
            </div>

            {(draftComputation.error || builderError) && (
              <Alert variant="destructive" role="alert">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{builderError ?? draftComputation.error}</AlertDescription>
              </Alert>
            )}

            {canEditDraft && (
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy || Boolean(draftComputation.error)}
                  onClick={handleSaveDraft}
                >
                  <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Salvar rascunho
                </Button>
                <Button
                  type="button"
                  disabled={
                    isBusy ||
                    Boolean(draftComputation.error) ||
                    draftItems.length === 0 ||
                    draftComputation.total_cents <= 0
                  }
                  onClick={handleApprovePlan}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {approveMutation.isPending
                    ? "Aprovando..."
                    : "Aprovar orçamento e gerar parcelas"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal de conclusão exigindo evolução SOAP */}
      <Dialog
        open={completeTargetItem !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setCompleteTargetItem(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            const target = returnFocusRef.current;
            returnFocusRef.current = null;
            if (target && target.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Concluir procedimento</DialogTitle>
            <DialogDescription>
              Para concluir <strong>{completeTargetItem?.procedure_name}</strong>, vincule a
              evolução clínica SOAP que comprova a execução.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {evolutions.length === 0 ? (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription className="text-xs">
                  Este paciente ainda não possui evolução SOAP registrada.{" "}
                  <Link to={`/pacientes/${patient.id}/prontuario`} className="underline">
                    Registrar no prontuário
                  </Link>
                  .
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="complete-evo-select">Evolução clínica SOAP *</Label>
                <Select value={selectedEvolutionId} onValueChange={setSelectedEvolutionId}>
                  <SelectTrigger id="complete-evo-select">
                    <SelectValue placeholder="Selecione uma evolução" />
                  </SelectTrigger>
                  <SelectContent>
                    {evolutions.map((evo) => (
                      <SelectItem key={evo.id} value={evo.id}>
                        {formatISODateTimeBR(evo.created_at)} — {evo.assessment}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {completeTargetItem?.tooth_fdi && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="complete-update-odontogram"
                    checked={updateOdontogramOnComplete}
                    onCheckedChange={(checked) => setUpdateOdontogramOnComplete(checked === true)}
                  />
                  <Label
                    htmlFor="complete-update-odontogram"
                    className="cursor-pointer text-xs leading-snug font-medium"
                  >
                    Atualizar odontograma do dente {completeTargetItem.tooth_fdi} ao confirmar
                    conclusão (OD-06)
                  </Label>
                </div>

                {updateOdontogramOnComplete && (
                  <div className="space-y-1.5">
                    <Label htmlFor="complete-odo-state">Novo estado no odontograma</Label>
                    <Select
                      value={completionOdontogramState}
                      onValueChange={(v) => setCompletionOdontogramState(v as ToothCondition)}
                    >
                      <SelectTrigger id="complete-odo-state">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {completeTargetItem.faces.length > 0 && (
                          <SelectItem value="restaurado">Restaurado (nas faces do item)</SelectItem>
                        )}
                        <SelectItem value="canal_endodontia">
                          Canal / Endodontia (dente inteiro)
                        </SelectItem>
                        <SelectItem value="ausente">Ausente (dente inteiro)</SelectItem>
                        <SelectItem value="implante">Implante (dente inteiro)</SelectItem>
                        <SelectItem value="higido">Hígido</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {completeError && (
              <Alert variant="destructive" role="alert">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{completeError}</AlertDescription>
              </Alert>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCompleteTargetItem(null)}
              disabled={itemStatusMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={itemStatusMutation.isPending || evolutions.length === 0}
              onClick={handleConfirmCompleteItem}
            >
              Confirmar conclusão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelTargetItem !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setCancelTargetItem(null);
        }}
        title="Cancelar item do plano?"
        description="O item será marcado como cancelado preservando seu vínculo histórico."
        confirmLabel="Confirmar cancelamento"
        destructive
        onConfirm={handleConfirmCancelItem}
      />
    </div>
  );
}
