import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ShieldCheck, UserRound } from "lucide-react";
import type { Patient } from "@/shared/types/domain";
import { calculateAgeYears, isMinor, isValidLocalDate } from "@/shared/lib/date";
import {
  patientInputSchema,
  patientToFormValues,
  type PatientInput,
  type ValidatedPatientPayload,
} from "@/features/patients/schemas/patient.schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface PatientFormProps {
  initialPatient?: Patient | null;
  submitLabel: string;
  isSubmitting?: boolean;
  serverError?: string | null;
  onSubmit: (values: PatientInput) => Promise<void> | void;
  onCancel: () => void;
}

export function PatientForm({
  initialPatient,
  submitLabel,
  isSubmitting = false,
  serverError,
  onSubmit,
  onCancel,
}: PatientFormProps) {
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PatientInput, unknown, ValidatedPatientPayload>({
    resolver: zodResolver(patientInputSchema),
    defaultValues: patientToFormValues(initialPatient),
  });

  const birthDate = watch("birth_date");
  const requiresGuardian = watch("requires_guardian") ?? false;
  const hasValidBirthDate = typeof birthDate === "string" && isValidLocalDate(birthDate);
  const minor = hasValidBirthDate ? isMinor(birthDate) : false;
  const age = hasValidBirthDate ? calculateAgeYears(birthDate) : null;
  const showGuardianSection = minor || requiresGuardian;

  return (
    <form
      onSubmit={handleSubmit(async (_transformed, event) => {
        void event;
        // Send raw form values to repository so server/repository boundary validates independently
        await onSubmit(watch());
      })}
      className="space-y-6"
      noValidate
    >
      {serverError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
            Identificação do Paciente
          </CardTitle>
          <CardDescription>
            Dados cadastrais e contato principal. Alertas clínicos permanecem exclusivamente no
            prontuário.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="patient-full-name">Nome completo *</Label>
            <Input
              id="patient-full-name"
              placeholder="Ex.: Mariana Figueiredo Nunes"
              {...register("full_name")}
            />
            {errors.full_name && (
              <p className="text-xs text-destructive">{errors.full_name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="patient-birth-date">Data de nascimento *</Label>
            <Input id="patient-birth-date" type="date" {...register("birth_date")} />
            {age !== null && age >= 0 && (
              <p className="text-xs text-muted-foreground">
                Idade calculada: <strong className="text-text-strong">{age} anos</strong>
                {minor ? " (menor de idade — responsável obrigatório)" : ""}
              </p>
            )}
            {errors.birth_date && (
              <p className="text-xs text-destructive">{errors.birth_date.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="patient-phone">Telefone (WhatsApp / contato) *</Label>
            <Input
              id="patient-phone"
              type="tel"
              placeholder="(91) 98765-4321"
              {...register("phone_e164")}
            />
            {errors.phone_e164 && (
              <p className="text-xs text-destructive">{errors.phone_e164.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="patient-cpf">CPF (opcional)</Label>
            <Input id="patient-cpf" placeholder="000.000.000-00" {...register("cpf")} />
            {errors.cpf && <p className="text-xs text-destructive">{errors.cpf.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="patient-email">E-mail (opcional)</Label>
            <Input
              id="patient-email"
              type="email"
              placeholder="paciente@exemplo.com"
              {...register("email")}
            />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="patient-address">Endereço (opcional)</Label>
            <Input
              id="patient-address"
              placeholder="Rua, número e bairro"
              {...register("address")}
            />
            {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
          </div>

          {initialPatient && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-4 py-3 sm:col-span-2">
              <div>
                <Label htmlFor="patient-active" className="text-sm font-medium">
                  Cadastro ativo
                </Label>
                <p className="text-xs text-muted-foreground">
                  Pacientes inativos preservam histórico e não aparecem na busca padrão.
                </p>
              </div>
              <Controller
                control={control}
                name="active"
                render={({ field }) => (
                  <Switch
                    id="patient-active"
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          )}

          {!minor && (
            <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3 sm:col-span-2">
              <Controller
                control={control}
                name="requires_guardian"
                render={({ field }) => (
                  <Checkbox
                    id="patient-requires-guardian"
                    checked={Boolean(field.value)}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    className="mt-0.5"
                  />
                )}
              />
              <div className="space-y-0.5">
                <Label htmlFor="patient-requires-guardian" className="cursor-pointer font-medium">
                  Paciente incapaz / possui responsável legal
                </Label>
                <p className="text-xs text-muted-foreground">
                  Quando marcado, os dados do responsável tornam-se obrigatórios e passam a ser o
                  contato operacional.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {showGuardianSection && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Responsável Legal {minor ? "(Obrigatório para menor de 18 anos)" : "(Obrigatório)"}
            </CardTitle>
            <CardDescription>
              O telefone do responsável será utilizado como contato operacional para confirmações.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="guardian-full-name">Nome do responsável *</Label>
              <Input
                id="guardian-full-name"
                placeholder="Ex.: Fernanda Matos"
                {...register("guardian.full_name")}
              />
              {errors.guardian?.full_name && (
                <p className="text-xs text-destructive">{errors.guardian.full_name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guardian-relationship">Vínculo / parentesco *</Label>
              <Input
                id="guardian-relationship"
                placeholder="Ex.: Mãe, Pai, Responsável legal"
                {...register("guardian.relationship")}
              />
              {errors.guardian?.relationship && (
                <p className="text-xs text-destructive">{errors.guardian.relationship.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guardian-phone">Telefone do responsável *</Label>
              <Input
                id="guardian-phone"
                type="tel"
                placeholder="(91) 98765-0000"
                {...register("guardian.phone_e164")}
              />
              {errors.guardian?.phone_e164 && (
                <p className="text-xs text-destructive">{errors.guardian.phone_e164.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guardian-cpf">CPF do responsável (opcional)</Label>
              <Input id="guardian-cpf" placeholder="000.000.000-00" {...register("guardian.cpf")} />
              {errors.guardian?.cpf && (
                <p className="text-xs text-destructive">{errors.guardian.cpf.message}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
