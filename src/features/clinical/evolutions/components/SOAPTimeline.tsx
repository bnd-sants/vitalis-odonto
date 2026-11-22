import { useLayoutEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, FilePlus2, FileText, GitCommitHorizontal } from "lucide-react";
import { toast } from "sonner";
import type { Appointment, ClinicalEvolution, Patient, User } from "@/shared/types/domain";
import { formatISODateTimeBR } from "@/shared/lib/date";
import { DEMO_USERS } from "@/features/auth";
import {
  evolutionFormSchema,
  type EvolutionFormValues,
} from "@/features/clinical/evolutions/schemas/evolution.schema";
import {
  useCreateAddendumMutation,
  useCreateEvolutionMutation,
} from "@/features/clinical/evolutions/hooks/use-evolutions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

interface SOAPTimelineProps {
  patient: Patient;
  evolutions: ClinicalEvolution[];
  appointments?: Appointment[];
  users?: readonly User[];
}

export function SOAPTimeline({
  patient,
  evolutions,
  appointments = [],
  users = DEMO_USERS,
}: SOAPTimelineProps) {
  const createMutation = useCreateEvolutionMutation(patient.id);
  const addendumMutation = useCreateAddendumMutation(patient.id);
  const [serverError, setServerError] = useState<string | null>(null);
  const [addendumTarget, setAddendumTarget] = useState<ClinicalEvolution | null>(null);
  const [addendumError, setAddendumError] = useState<string | null>(null);

  const returnFocusRef = useRef<HTMLElement | null>(null);
  const prevAddendumOpenRef = useRef(false);

  useLayoutEffect(() => {
    const isOpen = addendumTarget !== null;
    if (isOpen && !prevAddendumOpenRef.current && typeof document !== "undefined") {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    prevAddendumOpenRef.current = isOpen;
  }, [addendumTarget]);

  const patientAppointments = appointments.filter((a) => a.patient_id === patient.id);

  const mainForm = useForm<EvolutionFormValues>({
    resolver: zodResolver(evolutionFormSchema),
    defaultValues: {
      appointment_id: "none",
      subjective: "",
      objective: "",
      assessment: "",
      plan: "",
    },
  });

  const addendumForm = useForm<EvolutionFormValues>({
    resolver: zodResolver(evolutionFormSchema),
    defaultValues: {
      appointment_id: "none",
      subjective: "",
      objective: "",
      assessment: "",
      plan: "",
    },
  });

  const resolveAuthor = (authorId: string) => {
    const found = users.find((u) => u.id === authorId);
    return found ? `${found.full_name}${found.cro ? ` (${found.cro})` : ""}` : "Dentista";
  };

  const onCreateEvolution = async (values: EvolutionFormValues) => {
    setServerError(null);
    try {
      await createMutation.mutateAsync(values);
      mainForm.reset({
        appointment_id: "none",
        subjective: "",
        objective: "",
        assessment: "",
        plan: "",
      });
      toast.success("Evolução clínica registrada.");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Erro ao registrar evolução.");
    }
  };

  const openAddendumDialog = (evolution: ClinicalEvolution) => {
    setAddendumError(null);
    addendumForm.reset({
      appointment_id: evolution.appointment_id ?? "none",
      subjective: "",
      objective: "",
      assessment: "",
      plan: "",
    });
    setAddendumTarget(evolution);
  };

  const onCreateAddendum = async (values: EvolutionFormValues) => {
    if (!addendumTarget) return;
    setAddendumError(null);
    try {
      await addendumMutation.mutateAsync({
        supersedesId: addendumTarget.id,
        input: values,
      });
      setAddendumTarget(null);
      toast.success("Adendo registrado (registro original preservado).");
    } catch (err) {
      setAddendumError(err instanceof Error ? err.message : "Erro ao salvar adendo.");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FilePlus2 className="h-4 w-4 text-primary" aria-hidden="true" />
            Nova Evolução Clínica (SOAP)
          </CardTitle>
          <CardDescription>
            Registros são imutáveis após salvos. Correções posteriores geram um adendo vinculado.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={mainForm.handleSubmit(onCreateEvolution)}
            className="space-y-4"
            noValidate
          >
            {patientAppointments.length > 0 && (
              <div className="max-w-md space-y-1.5">
                <Label htmlFor="soap-appointment">Vincular à consulta (opcional)</Label>
                <Controller
                  control={mainForm.control}
                  name="appointment_id"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="soap-appointment">
                        <SelectValue placeholder="Sem vínculo de consulta" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem vínculo de consulta</SelectItem>
                        {patientAppointments.map((apt) => (
                          <SelectItem key={apt.id} value={apt.id}>
                            {formatISODateTimeBR(apt.starts_at)} ({apt.status})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="soap-subjective">Subjetivo (S) *</Label>
                <Textarea
                  id="soap-subjective"
                  rows={2}
                  placeholder="Relato do paciente, dor, desconforto..."
                  {...mainForm.register("subjective")}
                />
                {mainForm.formState.errors.subjective && (
                  <p className="text-xs text-destructive">
                    {mainForm.formState.errors.subjective.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="soap-objective">Objetivo (O) *</Label>
                <Textarea
                  id="soap-objective"
                  rows={2}
                  placeholder="Achados ao exame clínico intra/extraoral..."
                  {...mainForm.register("objective")}
                />
                {mainForm.formState.errors.objective && (
                  <p className="text-xs text-destructive">
                    {mainForm.formState.errors.objective.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="soap-assessment">Avaliação (A) *</Label>
                <Textarea
                  id="soap-assessment"
                  rows={2}
                  placeholder="Hipótese diagnóstica ou impressão clínica..."
                  {...mainForm.register("assessment")}
                />
                {mainForm.formState.errors.assessment && (
                  <p className="text-xs text-destructive">
                    {mainForm.formState.errors.assessment.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="soap-plan">Plano (P) *</Label>
                <Textarea
                  id="soap-plan"
                  rows={2}
                  placeholder="Conduta executada e próximos passos..."
                  {...mainForm.register("plan")}
                />
                {mainForm.formState.errors.plan && (
                  <p className="text-xs text-destructive">
                    {mainForm.formState.errors.plan.message}
                  </p>
                )}
              </div>
            </div>

            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Registrando..." : "Registrar evolução SOAP"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section aria-label="Timeline de evoluções clínicas" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-text-strong">
            Histórico de Evoluções ({evolutions.length})
          </h3>
        </div>

        {evolutions.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma evolução clínica registrada para este paciente.
            </CardContent>
          </Card>
        ) : (
          evolutions.map((evo) => {
            const parentEvo = evo.supersedes_id
              ? evolutions.find((item) => item.id === evo.supersedes_id)
              : null;

            return (
              <Card key={evo.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span className="text-sm font-semibold text-text-strong">
                        {resolveAuthor(evo.author_id)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        · {formatISODateTimeBR(evo.created_at)}
                      </span>
                      {evo.supersedes_id && (
                        <Badge variant="secondary" className="gap-1">
                          <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />
                          Adendo
                        </Badge>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openAddendumDialog(evo)}
                    >
                      Adicionar adendo
                    </Button>
                  </div>

                  {parentEvo && (
                    <p className="text-xs text-muted-foreground">
                      Retificação/complemento ao registro de{" "}
                      {formatISODateTimeBR(parentEvo.created_at)}.
                    </p>
                  )}
                </CardHeader>

                <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-md bg-muted/30 p-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Subjetivo (S)
                    </span>
                    <p className="mt-1 text-text-strong">{evo.subjective}</p>
                  </div>
                  <div className="rounded-md bg-muted/30 p-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Objetivo (O)
                    </span>
                    <p className="mt-1 text-text-strong">{evo.objective}</p>
                  </div>
                  <div className="rounded-md bg-muted/30 p-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Avaliação (A)
                    </span>
                    <p className="mt-1 text-text-strong">{evo.assessment}</p>
                  </div>
                  <div className="rounded-md bg-muted/30 p-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Plano (P)
                    </span>
                    <p className="mt-1 text-text-strong">{evo.plan}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </section>

      <Dialog
        open={addendumTarget !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setAddendumTarget(null);
        }}
      >
        <DialogContent
          className="max-h-[90vh] max-w-xl overflow-y-auto"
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
            <DialogTitle>Adicionar adendo à evolução</DialogTitle>
            <DialogDescription>
              A evolução original permanece inalterada. Este registro será vinculado por{" "}
              <code>supersedes_id</code>.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={addendumForm.handleSubmit(onCreateAddendum)}
            className="space-y-3"
            noValidate
          >
            <div className="space-y-1">
              <Label htmlFor="addendum-subjective">Subjetivo (S) *</Label>
              <Textarea
                id="addendum-subjective"
                rows={2}
                {...addendumForm.register("subjective")}
              />
              {addendumForm.formState.errors.subjective && (
                <p className="text-xs text-destructive">
                  {addendumForm.formState.errors.subjective.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="addendum-objective">Objetivo (O) *</Label>
              <Textarea id="addendum-objective" rows={2} {...addendumForm.register("objective")} />
              {addendumForm.formState.errors.objective && (
                <p className="text-xs text-destructive">
                  {addendumForm.formState.errors.objective.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="addendum-assessment">Avaliação (A) *</Label>
              <Textarea
                id="addendum-assessment"
                rows={2}
                {...addendumForm.register("assessment")}
              />
              {addendumForm.formState.errors.assessment && (
                <p className="text-xs text-destructive">
                  {addendumForm.formState.errors.assessment.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="addendum-plan">Plano (P) *</Label>
              <Textarea id="addendum-plan" rows={2} {...addendumForm.register("plan")} />
              {addendumForm.formState.errors.plan && (
                <p className="text-xs text-destructive">
                  {addendumForm.formState.errors.plan.message}
                </p>
              )}
            </div>

            {addendumError && (
              <Alert variant="destructive" role="alert">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{addendumError}</AlertDescription>
              </Alert>
            )}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddendumTarget(null)}
                disabled={addendumMutation.isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={addendumMutation.isPending}>
                {addendumMutation.isPending ? "Salvando adendo..." : "Registrar adendo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
