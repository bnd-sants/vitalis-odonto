import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  CalendarClock,
  CalendarPlus,
  Check,
  Compass,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Save,
  ShieldCheck,
  StickyNote,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import type { Patient, PatientTagCode } from "@/shared/types/domain";
import {
  calculateAgeYears,
  formatISODateTimeBR,
  formatLocalDateBR,
  isMinor,
} from "@/shared/lib/date";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { cn } from "@/lib/utils";
import { hasPermission, useSessionQuery } from "@/features/auth";
import { useUpdatePatientMutation } from "@/features/patients/hooks/use-patients";
import { buildSchedulePrefillUrl } from "@/features/patients/lib/patient-retention";
import { PATIENT_TAG_OPTIONS } from "@/features/patients/lib/patient-tags";
import { patientToFormValues } from "@/features/patients/schemas/patient.schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

function sameTagSet(a: readonly PatientTagCode[], b: readonly PatientTagCode[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const setB = new Set(b);
  return a.every((code) => setB.has(code));
}

export function PatientOverviewPage() {
  const { patient } = useOutletContext<{ patient: Patient }>();
  const { data: session } = useSessionQuery();
  const canWrite = hasPermission(session?.user, "patients:write");
  const updateMutation = useUpdatePatientMutation(patient.id);

  const [draftTags, setDraftTags] = useState<PatientTagCode[]>(() =>
    patient.tags ? [...patient.tags] : [],
  );
  const [draftQuickNotes, setDraftQuickNotes] = useState<string>(patient.quick_notes ?? "");

  useEffect(() => {
    setDraftTags(patient.tags ? [...patient.tags] : []);
    setDraftQuickNotes(patient.quick_notes ?? "");
  }, [patient.id, patient.updated_at, patient.tags, patient.quick_notes]);

  const minor = isMinor(patient.birth_date);
  const age = calculateAgeYears(patient.birth_date);
  const operationalPhone = getOperationalPhone(patient);

  const isDirty = useMemo(() => {
    const persistedTags = patient.tags ?? [];
    const persistedNotes = (patient.quick_notes ?? "").trim();
    return !sameTagSet(draftTags, persistedTags) || draftQuickNotes.trim() !== persistedNotes;
  }, [draftTags, draftQuickNotes, patient.tags, patient.quick_notes]);

  const handleToggleTag = (code: PatientTagCode) => {
    if (!canWrite) {
      return;
    }
    setDraftTags((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  };

  const handleSaveQuickCard = async () => {
    if (!canWrite) {
      return;
    }
    try {
      const baseValues = patientToFormValues(patient);
      await updateMutation.mutateAsync({
        ...baseValues,
        tags: draftTags,
        quick_notes: draftQuickNotes,
      });
      toast.success("Etiquetas e bloco de notas salvos.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar etiquetas e notas rápidas.");
    }
  };

  const recallScheduleUrl = buildSchedulePrefillUrl({
    patientId: patient.id,
    reason: "Retorno periódico",
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
            Dados Cadastrais
          </CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link to={`/pacientes/${patient.id}/editar`}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Editar
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div>
            <span className="block text-xs text-muted-foreground">Nome completo</span>
            <span className="font-medium text-text-strong">{patient.full_name}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs text-muted-foreground">Nascimento</span>
              <span className="font-medium text-text-strong">
                {formatLocalDateBR(patient.birth_date)} ({age} anos)
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">CPF</span>
              <span className="font-medium text-text-strong">
                {patient.cpf ? formatCPF(patient.cpf) : "Não informado"}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs text-muted-foreground">Telefone do paciente</span>
              <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {formatPhoneBR(patient.phone_e164)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">E-mail</span>
              <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {patient.email ?? "Não informado"}
              </span>
            </div>
          </div>
          <div>
            <span className="block text-xs text-muted-foreground">Endereço</span>
            <span className="inline-flex items-center gap-1 font-medium text-text-strong">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              {patient.address ?? "Não informado"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
            <div>
              <span className="block text-xs text-muted-foreground">Origem do paciente</span>
              <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                <Compass className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {patient.referral_source ?? "Não informada"}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">Próximo retorno</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                  <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  {patient.next_recall_date
                    ? formatLocalDateBR(patient.next_recall_date)
                    : "Não programado"}
                </span>
                {patient.active && (
                  <Link
                    to={recallScheduleUrl}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                    Agendar retorno
                  </Link>
                )}
              </div>
            </div>
          </div>
          <div className="border-t border-border pt-2 text-xs text-muted-foreground">
            Atualizado em {formatISODateTimeBR(patient.updated_at)}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            Responsável Legal & Contato Operacional
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-lg border border-primary/20 bg-primary-50/50 p-3">
            <span className="block text-xs font-medium text-primary-800">
              Contato operacional para confirmações
            </span>
            <p className="mt-0.5 text-base font-semibold text-text-strong">
              {formatPhoneBR(operationalPhone)}
            </p>
            <p className="text-xs text-muted-foreground">
              {patient.guardian
                ? "Direcionado automaticamente ao responsável legal."
                : "Direcionado ao próprio paciente."}
            </p>
          </div>

          {patient.guardian ? (
            <div className="space-y-2.5">
              <div>
                <span className="block text-xs text-muted-foreground">Nome do responsável</span>
                <span className="font-medium text-text-strong">{patient.guardian.full_name}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs text-muted-foreground">Vínculo</span>
                  <span className="font-medium text-text-strong">
                    {patient.guardian.relationship}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-muted-foreground">CPF</span>
                  <span className="font-medium text-text-strong">
                    {patient.guardian.cpf ? formatCPF(patient.guardian.cpf) : "Não informado"}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {minor
                ? "Paciente menor de idade — adicione um responsável legal."
                : "Paciente adulto sem responsável legal vinculado."}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <StickyNote className="h-4 w-4 text-primary" aria-hidden="true" />
              Etiquetas Operacionais & Bloco de Notas Rápido
            </CardTitle>
            <CardDescription className="mt-1">
              Sinalizações administrativas da recepção e preferências do paciente. Alertas clínicos
              e alergias permanecem exclusivamente no prontuário.
            </CardDescription>
          </div>
          {canWrite && (
            <Button
              type="button"
              size="sm"
              disabled={!isDirty || updateMutation.isPending}
              onClick={handleSaveQuickCard}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {updateMutation.isPending ? "Salvando..." : "Salvar notas e etiquetas"}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Etiquetas operacionais
            </span>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Selecionar etiquetas operacionais"
            >
              {PATIENT_TAG_OPTIONS.map((tag) => {
                const isSelected = draftTags.includes(tag.code);
                return (
                  <button
                    key={tag.code}
                    type="button"
                    disabled={!canWrite || updateMutation.isPending}
                    aria-pressed={isSelected}
                    title={tag.description}
                    onClick={() => handleToggleTag(tag.code)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60",
                      isSelected
                        ? cn(tag.badgeClassName, "ring-1 ring-current/25")
                        : "border-border bg-surface text-muted-foreground hover:bg-muted hover:text-text-strong",
                    )}
                  >
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        isSelected ? tag.dotClassName : "bg-muted-foreground/40",
                      )}
                      aria-hidden="true"
                    />
                    <span>{tag.label}</span>
                    {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="overview-quick-notes">Bloco de notas rápido</Label>
            <Textarea
              id="overview-quick-notes"
              rows={3}
              maxLength={1000}
              disabled={!canWrite || updateMutation.isPending}
              value={draftQuickNotes}
              onChange={(event) => setDraftQuickNotes(event.target.value)}
              placeholder="Ex.: Prefere consultas após 16h, avisar 1 dia antes pelo WhatsApp..."
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Uso exclusivo para recados e preferências administrativas da equipe.</span>
              <span>{draftQuickNotes.length}/1000</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
