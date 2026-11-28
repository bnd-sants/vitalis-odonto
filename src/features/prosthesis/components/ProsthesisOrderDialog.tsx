import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import type { Patient, ProsthesisOrder, User } from "@/shared/types/domain";
import { formatCentsToBRL } from "@/shared/lib/money";
import {
  PROSTHESIS_TYPE_PRESETS,
  defaultProsthesisOrderFormValues,
  formValuesToProsthesisOrderInput,
  prosthesisOrderFormSchema,
  type ProsthesisOrderFormValues,
} from "@/features/prosthesis/schemas/prosthesis.schema";
import {
  useCreateProsthesisOrderMutation,
  useUpdateProsthesisOrderMutation,
} from "@/features/prosthesis/hooks/use-prosthesis";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ProsthesisOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patients: Patient[];
  dentists: User[];
  defaultDentistId?: string;
  editingOrder?: ProsthesisOrder | null;
  onSaved?: (order: ProsthesisOrder) => void;
}

function formatCentsForInput(cents: ProsthesisOrder["cost_cents"]): string {
  if (cents === undefined) {
    return "";
  }
  return formatCentsToBRL(cents)
    .replace(/^R\$\s?/, "")
    .trim();
}

export function ProsthesisOrderDialog({
  open,
  onOpenChange,
  patients,
  dentists,
  defaultDentistId = "",
  editingOrder = null,
  onSaved,
}: ProsthesisOrderDialogProps) {
  const createMutation = useCreateProsthesisOrderMutation();
  const updateMutation = useUpdateProsthesisOrderMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const isEditing = Boolean(editingOrder);
  const selectablePatients = patients.filter(
    (patient) => patient.active || patient.id === editingOrder?.patient_id,
  );
  const selectableDentists = dentists.filter(
    (dentist) => dentist.active || dentist.id === editingOrder?.dentist_id,
  );
  const fallbackDentistId = defaultDentistId || selectableDentists[0]?.id || "";

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ProsthesisOrderFormValues>({
    resolver: zodResolver(prosthesisOrderFormSchema),
    defaultValues: defaultProsthesisOrderFormValues(fallbackDentistId),
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    setServerError(null);
    if (editingOrder) {
      reset({
        patient_id: editingOrder.patient_id,
        dentist_id: editingOrder.dentist_id,
        tooth_fdi: editingOrder.tooth_fdi ?? "",
        procedure_name: editingOrder.procedure_name,
        prosthesis_type: editingOrder.prosthesis_type,
        laboratory_name: editingOrder.laboratory_name,
        shade: editingOrder.shade ?? "",
        cost_brl: formatCentsForInput(editingOrder.cost_cents),
        due_date: editingOrder.due_date ?? "",
        notes: editingOrder.notes ?? "",
      });
    } else {
      reset(defaultProsthesisOrderFormValues(fallbackDentistId));
    }
  }, [open, editingOrder, fallbackDentistId, reset]);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values: ProsthesisOrderFormValues) => {
    setServerError(null);
    const payload = formValuesToProsthesisOrderInput(values, {
      treatment_plan_id: editingOrder?.treatment_plan_id,
      treatment_item_id: editingOrder?.treatment_item_id,
    });

    try {
      const saved = editingOrder
        ? await updateMutation.mutateAsync({ id: editingOrder.id, input: payload })
        : await createMutation.mutateAsync(payload);

      toast.success(
        isEditing
          ? "Pedido de prótese atualizado com sucesso."
          : "Solicitação de prótese criada na coluna Solicitação.",
      );
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Erro ao salvar pedido de prótese.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-primary" aria-hidden="true" />
            {isEditing ? "Editar pedido de prótese" : "Nova solicitação de prótese"}
          </DialogTitle>
          <DialogDescription>
            Registre peça, laboratório parceiro, escala de cor, custo e previsão de retorno à
            clínica.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-patient">Paciente *</Label>
              <Controller
                name="patient_id"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="prosthesis-patient" aria-label="Paciente">
                      <SelectValue placeholder="Selecione o paciente" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectablePatients.length === 0 ? (
                        <SelectItem value="__empty__" disabled>
                          Nenhum paciente ativo cadastrado
                        </SelectItem>
                      ) : (
                        selectablePatients.map((patient) => (
                          <SelectItem key={patient.id} value={patient.id}>
                            {patient.full_name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.patient_id && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.patient_id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-dentist">Dentista responsável *</Label>
              <Controller
                name="dentist_id"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="prosthesis-dentist" aria-label="Dentista responsável">
                      <SelectValue placeholder="Selecione o dentista" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectableDentists.map((dentist) => (
                        <SelectItem key={dentist.id} value={dentist.id}>
                          {dentist.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.dentist_id && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.dentist_id.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prosthesis-procedure-name">Procedimento *</Label>
            <Input
              id="prosthesis-procedure-name"
              placeholder="Ex.: Coroa protética sobre implante"
              {...register("procedure_name")}
            />
            {errors.procedure_name && (
              <p className="text-xs text-destructive" role="alert">
                {errors.procedure_name.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="prosthesis-type">Tipo de prótese *</Label>
            <Input
              id="prosthesis-type"
              placeholder="Ex.: Coroa em Zircônia"
              {...register("prosthesis_type")}
            />
            <div className="flex flex-wrap gap-1.5" aria-label="Atalhos de preenchimento">
              {PROSTHESIS_TYPE_PRESETS.slice(0, 5).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setValue("prosthesis_type", preset, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                  className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary-50 hover:text-primary-800"
                >
                  {preset}
                </button>
              ))}
            </div>
            {errors.prosthesis_type && (
              <p className="text-xs text-destructive" role="alert">
                {errors.prosthesis_type.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-laboratory">Laboratório *</Label>
              <Input
                id="prosthesis-laboratory"
                placeholder="Ex.: Lab Prótese Belém"
                {...register("laboratory_name")}
              />
              {errors.laboratory_name && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.laboratory_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-due-date">Previsão de entrega</Label>
              <Input id="prosthesis-due-date" type="date" {...register("due_date")} />
              {errors.due_date && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.due_date.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-tooth-fdi">Dente (FDI)</Label>
              <Input id="prosthesis-tooth-fdi" placeholder="Ex.: 26" {...register("tooth_fdi")} />
              {errors.tooth_fdi && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.tooth_fdi.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-shade">Cor / Escala</Label>
              <Input id="prosthesis-shade" placeholder="Ex.: A2" {...register("shade")} />
              {errors.shade && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.shade.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prosthesis-cost-brl">Custo lab (R$)</Label>
              <Input
                id="prosthesis-cost-brl"
                inputMode="decimal"
                placeholder="Ex.: 420,00"
                {...register("cost_brl")}
              />
              {errors.cost_brl && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.cost_brl.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prosthesis-notes">Observações para o laboratório</Label>
            <Textarea
              id="prosthesis-notes"
              rows={3}
              placeholder="Detalhes de moldagem, prova de estrutura, ajuste oclusal..."
              {...register("notes")}
            />
            {errors.notes && (
              <p className="text-xs text-destructive" role="alert">
                {errors.notes.message}
              </p>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : isEditing ? "Salvar alterações" : "Criar solicitação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
