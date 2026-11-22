import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, History, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Anamnesis, Patient, PregnancyStatus, TriState, User } from "@/shared/types/domain";
import { formatISODateTimeBR } from "@/shared/lib/date";
import { DEMO_USERS } from "@/features/auth";
import {
  anamnesisFormSchema,
  anamnesisToFormValues,
  type AnamnesisFormValues,
} from "@/features/clinical/anamnesis/schemas/anamnesis.schema";
import { useCreateAnamnesisVersionMutation } from "@/features/clinical/anamnesis/hooks/use-anamnesis";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface AnamnesisFormProps {
  patient: Patient;
  currentAnamnesis: Anamnesis | null | undefined;
  versions: Anamnesis[];
  users?: readonly User[];
}

const TRI_STATE_OPTIONS: ReadonlyArray<{ value: TriState; label: string }> = [
  { value: "sim", label: "Sim" },
  { value: "nao", label: "Não" },
  { value: "desconhecido", label: "Não informado" },
];

const PREGNANCY_OPTIONS: ReadonlyArray<{ value: PregnancyStatus; label: string }> = [
  { value: "sim", label: "Sim" },
  { value: "nao", label: "Não" },
  { value: "nao_se_aplica", label: "Não se aplica" },
  { value: "desconhecido", label: "Não informado" },
];

function formatTriStateLabel(value: TriState | PregnancyStatus): string {
  switch (value) {
    case "sim":
      return "Sim";
    case "nao":
      return "Não";
    case "nao_se_aplica":
      return "Não se aplica";
    case "desconhecido":
      return "Não informado";
  }
}

export function AnamnesisForm({
  patient,
  currentAnamnesis,
  versions,
  users = DEMO_USERS,
}: AnamnesisFormProps) {
  const createVersionMutation = useCreateAnamnesisVersionMutation(patient.id);
  const [serverError, setServerError] = useState<string | null>(null);
  const [inspectedVersionId, setInspectedVersionId] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AnamnesisFormValues>({
    resolver: zodResolver(anamnesisFormSchema),
    defaultValues: anamnesisToFormValues(currentAnamnesis),
  });

  useEffect(() => {
    reset(anamnesisToFormValues(currentAnamnesis));
  }, [currentAnamnesis, reset]);

  const allergiesField = useFieldArray({ control, name: "allergies" });
  const medicationsField = useFieldArray({ control, name: "medications" });

  const nextVersionNumber =
    versions.length > 0 ? Math.max(...versions.map((v) => v.version)) + 1 : 1;

  const inspectedVersion = versions.find((v) => v.id === inspectedVersionId) ?? null;

  const resolveAuthorName = (authorId: string) => {
    const found = users.find((u) => u.id === authorId);
    return found ? `${found.full_name}${found.cro ? ` (${found.cro})` : ""}` : "Dentista";
  };

  const onSubmit = async (values: AnamnesisFormValues) => {
    setServerError(null);
    try {
      const created = await createVersionMutation.mutateAsync(values);
      toast.success(`Anamnese salva como versão v${created.version}.`);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Erro ao salvar nova versão.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                Anamnese Clínica {currentAnamnesis ? `(vigente: v${currentAnamnesis.version})` : ""}
              </CardTitle>
              <CardDescription>
                Cada gravação gera uma nova versão imutável (`v{nextVersionNumber}`). “Não
                informado” é preservado como pendência e nunca convertido em “Não”.
              </CardDescription>
            </div>
            <Badge variant="outline">Nova revisão: v{nextVersionNumber}</Badge>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
            {patient.guardian && (
              <Alert className="border-primary/30 bg-primary-50/70 text-primary-800">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <AlertDescription className="text-xs">
                  Odontopediatria / paciente com responsável: confirme as respostas com{" "}
                  <strong>{patient.guardian.full_name}</strong> ({patient.guardian.relationship}).
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="anamnesis-chief-complaint">Queixa principal *</Label>
              <Textarea
                id="anamnesis-chief-complaint"
                rows={2}
                placeholder="Descreva o motivo da consulta ou relato principal..."
                {...register("chief_complaint")}
              />
              {errors.chief_complaint && (
                <p className="text-xs text-destructive">{errors.chief_complaint.message}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TriStateFieldset
                legend="Hipertensão"
                name="hypertension"
                control={control}
                options={TRI_STATE_OPTIONS}
              />
              <TriStateFieldset
                legend="Diabetes"
                name="diabetes"
                control={control}
                options={TRI_STATE_OPTIONS}
              />
              <TriStateFieldset
                legend="Uso de anticoagulantes"
                name="uses_anticoagulants"
                control={control}
                options={TRI_STATE_OPTIONS}
              />
              <TriStateFieldset
                legend="Gestação"
                name="pregnancy"
                control={control}
                options={PREGNANCY_OPTIONS}
              />
            </div>

            {/* Alergias */}
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-text-strong">Alergias</h3>
                  <p className="text-xs text-muted-foreground">
                    Alergias ativas disparam alerta fixo no topo de todas as telas do paciente.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    allergiesField.append({ substance: "", reaction: "", active: true })
                  }
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar alergia
                </Button>
              </div>

              {allergiesField.fields.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma alergia registrada.</p>
              ) : (
                <div className="space-y-3">
                  {allergiesField.fields.map((fieldItem, index) => (
                    <div
                      key={fieldItem.id}
                      className="grid gap-2 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_auto_auto]"
                    >
                      <div className="space-y-1">
                        <Label htmlFor={`allergy-sub-${index}`} className="text-xs">
                          Substância *
                        </Label>
                        <Input
                          id={`allergy-sub-${index}`}
                          placeholder="Ex.: Penicilina"
                          {...register(`allergies.${index}.substance`)}
                        />
                        {errors.allergies?.[index]?.substance && (
                          <p className="text-xs text-destructive">
                            {errors.allergies[index]?.substance?.message}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`allergy-react-${index}`} className="text-xs">
                          Reação
                        </Label>
                        <Input
                          id={`allergy-react-${index}`}
                          placeholder="Ex.: Urticária"
                          {...register(`allergies.${index}.reaction`)}
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <Controller
                          control={control}
                          name={`allergies.${index}.active`}
                          render={({ field }) => (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={(checked) => field.onChange(checked === true)}
                              />
                              Ativa
                            </label>
                          )}
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover alergia ${index + 1}`}
                          onClick={() => allergiesField.remove(index)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Medicações */}
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-text-strong">Medicamentos em uso</h3>
                  <p className="text-xs text-muted-foreground">
                    Registre fármacos contínuos e dosagens informadas.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => medicationsField.append({ name: "", dosage: "", active: true })}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar medicamento
                </Button>
              </div>

              {medicationsField.fields.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhum medicamento informado.</p>
              ) : (
                <div className="space-y-3">
                  {medicationsField.fields.map((fieldItem, index) => (
                    <div
                      key={fieldItem.id}
                      className="grid gap-2 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_auto_auto]"
                    >
                      <div className="space-y-1">
                        <Label htmlFor={`med-name-${index}`} className="text-xs">
                          Medicamento *
                        </Label>
                        <Input
                          id={`med-name-${index}`}
                          placeholder="Ex.: Losartana"
                          {...register(`medications.${index}.name`)}
                        />
                        {errors.medications?.[index]?.name && (
                          <p className="text-xs text-destructive">
                            {errors.medications[index]?.name?.message}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`med-dosage-${index}`} className="text-xs">
                          Dose / posologia
                        </Label>
                        <Input
                          id={`med-dosage-${index}`}
                          placeholder="Ex.: 50 mg/dia"
                          {...register(`medications.${index}.dosage`)}
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <Controller
                          control={control}
                          name={`medications.${index}.active`}
                          render={({ field }) => (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={(checked) => field.onChange(checked === true)}
                              />
                              Ativo
                            </label>
                          )}
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover medicamento ${index + 1}`}
                          onClick={() => medicationsField.remove(index)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="anamnesis-medical-history">História médica</Label>
                <Textarea
                  id="anamnesis-medical-history"
                  rows={2}
                  placeholder="Comorbidades, cirurgias, internações..."
                  {...register("medical_history")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="anamnesis-dental-history">História odontológica</Label>
                <Textarea
                  id="anamnesis-dental-history"
                  rows={2}
                  placeholder="Tratamentos anteriores, sensibilidade..."
                  {...register("dental_history")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="anamnesis-notes">Observações clínicas</Label>
              <Textarea
                id="anamnesis-notes"
                rows={2}
                placeholder="Notas complementares da anamnese..."
                {...register("notes")}
              />
            </div>

            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={createVersionMutation.isPending}>
                {createVersionMutation.isPending
                  ? "Salvando revisão..."
                  : `Salvar nova versão (v${nextVersionNumber})`}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Histórico de versões */}
      <aside aria-label="Versões da anamnese" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              Histórico de Versões
            </CardTitle>
            <CardDescription>Versões anteriores permanecem legíveis e imutáveis.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {versions.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhuma versão registrada ainda.</p>
            ) : (
              versions.map((ver) => {
                const isSelected = inspectedVersion?.id === ver.id;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => setInspectedVersionId(isSelected ? null : ver.id)}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted/40",
                      isSelected ? "border-primary bg-primary-50/40" : "border-border",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-text-strong">
                        Versão v{ver.version}
                      </span>
                      {ver.is_current && <Badge>Vigente</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatISODateTimeBR(ver.created_at)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {resolveAuthorName(ver.author_id)}
                    </p>
                  </button>
                );
              })
            )}

            {inspectedVersion && (
              <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <div className="font-semibold text-text-strong">
                  Detalhes da versão v{inspectedVersion.version}
                </div>
                <p>
                  <strong>Queixa:</strong> {inspectedVersion.chief_complaint}
                </p>
                <p>
                  <strong>Hipertensão:</strong> {formatTriStateLabel(inspectedVersion.hypertension)}{" "}
                  · <strong>Diabetes:</strong> {formatTriStateLabel(inspectedVersion.diabetes)}
                </p>
                <p>
                  <strong>Anticoagulantes:</strong>{" "}
                  {formatTriStateLabel(inspectedVersion.uses_anticoagulants)} ·{" "}
                  <strong>Gestação:</strong> {formatTriStateLabel(inspectedVersion.pregnancy)}
                </p>
                <p>
                  <strong>Alergias:</strong>{" "}
                  {inspectedVersion.allergies.length > 0
                    ? inspectedVersion.allergies
                        .map((a) => `${a.substance}${a.active ? "" : " (inativa)"}`)
                        .join(", ")
                    : "Nenhuma"}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

function TriStateFieldset<T extends string>({
  legend,
  name,
  control,
  options,
}: {
  legend: string;
  name: "hypertension" | "diabetes" | "uses_anticoagulants" | "pregnancy";
  control: ReturnType<typeof useForm<AnamnesisFormValues>>["control"];
  options: ReadonlyArray<{ value: T; label: string }>;
}) {
  return (
    <fieldset className="rounded-lg border border-border p-3">
      <legend className="px-1 text-xs font-semibold text-text-strong">{legend}</legend>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <div className="mt-1 flex flex-wrap gap-2">
            {options.map((opt) => {
              const checked = field.value === opt.value;
              return (
                <label
                  key={opt.value}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                    checked
                      ? "border-primary bg-primary-50 text-primary-800"
                      : "border-border bg-surface text-muted-foreground hover:bg-muted",
                  )}
                >
                  <input
                    type="radio"
                    name={`anamnesis-${name}`}
                    value={opt.value}
                    checked={checked}
                    onChange={() => field.onChange(opt.value)}
                    className="accent-primary"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        )}
      />
    </fieldset>
  );
}
