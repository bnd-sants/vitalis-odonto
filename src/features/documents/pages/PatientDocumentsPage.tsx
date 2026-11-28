import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  FileCheck2,
  FileSignature,
  FileText,
  Lock,
  Pill,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { PatientDocumentType, PrescriptionLineItem } from "@/shared/types/domain";
import { sharedDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import { formatISODateTimeBR } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import { DEMO_USERS, hasPermission, useSessionQuery } from "@/features/auth";
import type { PatientOutletContext } from "@/features/clinical";
import { usePatientTreatmentPlansQuery } from "@/features/treatment-plans";
import {
  DOCUMENT_TYPE_LABELS,
  type CreatePatientDocumentInput,
} from "@/features/documents/schemas/document.schema";
import {
  buildCertificateDocument,
  buildContractDocument,
  buildPrescriptionDocument,
  buildTcleDocument,
} from "@/features/documents/lib/document-templates";
import {
  useCreatePatientDocumentMutation,
  usePatientDocumentsQuery,
} from "@/features/documents/hooks/use-documents";
import { EmptyState } from "@/shared/components/EmptyState";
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
import { Textarea } from "@/components/ui/textarea";

interface PrescriptionRowDraft {
  rowKey: string;
  medication: string;
  dosage: string;
  duration: string;
  instructions: string;
}

function makeRowKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rx-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function emptyPrescriptionRow(): PrescriptionRowDraft {
  return {
    rowKey: makeRowKey(),
    medication: "",
    dosage: "",
    duration: "",
    instructions: "",
  };
}

export function PatientDocumentsPage() {
  const { patient } = useOutletContext<PatientOutletContext>();
  const { data: session } = useSessionQuery();

  const canClinical = hasPermission(session?.user, "clinical:access");
  const canContract = hasPermission(session?.user, "plans:read");

  const { data: documents = [], isLoading } = usePatientDocumentsQuery(patient.id);
  const { data: plans = [] } = usePatientTreatmentPlansQuery(canContract ? patient.id : undefined);
  const createMutation = useCreatePatientDocumentMutation(patient.id);

  const approvedPlans = useMemo(
    () => plans.filter((entry) => entry.plan.status !== "rascunho"),
    [plans],
  );

  const [filterType, setFilterType] = useState<PatientDocumentType | "all">("all");
  const [dialogType, setDialogType] = useState<PatientDocumentType | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Common editable document fields
  const [docTitle, setDocTitle] = useState("");
  const [docBody, setDocBody] = useState("");
  const [bodyManuallyEdited, setBodyManuallyEdited] = useState(false);

  // Prescription fields
  const [rxRows, setRxRows] = useState<PrescriptionRowDraft[]>([emptyPrescriptionRow()]);
  const [rxNotes, setRxNotes] = useState("");

  // Certificate fields
  const [certDays, setCertDays] = useState("1");
  const [certPeriod, setCertPeriod] = useState("");
  const [certCid, setCertCid] = useState("");
  const [certCidAuthorized, setCertCidAuthorized] = useState(false);
  const [certNotes, setCertNotes] = useState("");

  // TCLE fields
  const [tcleProcedure, setTcleProcedure] = useState("");
  const [tcleRisks, setTcleRisks] = useState("");

  // Contract fields
  const [selectedPlanId, setSelectedPlanId] = useState("");

  const clinicInfo = useMemo(
    () => ({ name: session?.clinic.name ?? "Vitalis Odonto" }),
    [session?.clinic.name],
  );

  const professionalInfo = useMemo(
    () => ({
      full_name: session?.user.full_name ?? "Profissional Responsável",
      cro: session?.user.cro,
    }),
    [session?.user.full_name, session?.user.cro],
  );

  const resolvePlanDentistInfo = (dentistId: string) => {
    const found =
      (session?.clinic.id
        ? sharedDemoDirectoryStore.findUserById(session.clinic.id, dentistId)
        : null) ?? DEMO_USERS.find((u) => u.id === dentistId);
    return {
      full_name: found?.full_name ?? professionalInfo.full_name,
      cro: found?.cro ?? professionalInfo.cro,
    };
  };

  const regenerateTemplate = (
    type: PatientDocumentType,
    overrides?: {
      rxRows?: PrescriptionRowDraft[];
      rxNotes?: string;
      certDays?: string;
      certPeriod?: string;
      certCid?: string;
      certCidAuthorized?: boolean;
      certNotes?: string;
      tcleProcedure?: string;
      tcleRisks?: string;
      selectedPlanId?: string;
    },
    force = false,
  ) => {
    if (bodyManuallyEdited && !force) {
      return;
    }

    if (type === "receituario") {
      const rows = overrides?.rxRows ?? rxRows;
      const validItems: PrescriptionLineItem[] = rows
        .filter((r) => r.medication.trim() || r.dosage.trim())
        .map((r) => ({
          medication: r.medication.trim() || "Medicamento",
          dosage: r.dosage.trim() || "Conforme orientação",
          duration: r.duration.trim() || undefined,
          instructions: r.instructions.trim() || undefined,
        }));
      const tpl = buildPrescriptionDocument({
        clinic: clinicInfo,
        patient,
        professional: professionalInfo,
        items:
          validItems.length > 0 ? validItems : [{ medication: "Medicamento", dosage: "Posologia" }],
        notes: overrides?.rxNotes ?? rxNotes,
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
      return;
    }

    if (type === "atestado") {
      const daysRaw = overrides?.certDays ?? certDays;
      const parsedDays = daysRaw.trim() ? Number(daysRaw) : undefined;
      const tpl = buildCertificateDocument({
        clinic: clinicInfo,
        patient,
        professional: professionalInfo,
        days:
          parsedDays !== undefined && Number.isInteger(parsedDays) && parsedDays > 0
            ? parsedDays
            : undefined,
        period: overrides?.certPeriod ?? certPeriod,
        cidCode: overrides?.certCid ?? certCid,
        cidAuthorized: overrides?.certCidAuthorized ?? certCidAuthorized,
        notes: overrides?.certNotes ?? certNotes,
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
      return;
    }

    if (type === "tcle") {
      const procText =
        (overrides?.tcleProcedure ?? tcleProcedure).trim() || "Tratamento odontológico";
      const tpl = buildTcleDocument({
        clinic: clinicInfo,
        patient,
        professional: professionalInfo,
        procedureSummary: procText,
        risksAndCare: overrides?.tcleRisks ?? tcleRisks,
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
      return;
    }

    if (type === "contrato") {
      const targetPlanId = overrides?.selectedPlanId ?? selectedPlanId;
      const planDetails = approvedPlans.find((entry) => entry.plan.id === targetPlanId);
      if (!planDetails) {
        setDocTitle(`Contrato Odontológico — ${patient.full_name}`);
        setDocBody("");
        return;
      }
      const tpl = buildContractDocument({
        clinic: clinicInfo,
        patient,
        professional: resolvePlanDentistInfo(planDetails.plan.dentist_id),
        planDetails,
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
    }
  };

  const openDocumentDialog = (type: PatientDocumentType) => {
    setFormError(null);
    setBodyManuallyEdited(false);
    setDialogType(type);

    if (type === "receituario") {
      const initialRows = [emptyPrescriptionRow()];
      setRxRows(initialRows);
      setRxNotes("");
      const tpl = buildPrescriptionDocument({
        clinic: clinicInfo,
        patient,
        professional: professionalInfo,
        items: [{ medication: "Medicamento", dosage: "Posologia" }],
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
    } else if (type === "atestado") {
      setCertDays("1");
      setCertPeriod("");
      setCertCid("");
      setCertCidAuthorized(false);
      setCertNotes("");
      const tpl = buildCertificateDocument({
        clinic: clinicInfo,
        patient,
        professional: professionalInfo,
        days: 1,
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
    } else if (type === "tcle") {
      const initialProcedure = "";
      setTcleProcedure(initialProcedure);
      setTcleRisks("");
      const tpl = buildTcleDocument({
        clinic: clinicInfo,
        patient,
        professional: professionalInfo,
        procedureSummary: "Tratamento odontológico proposto",
      });
      setDocTitle(tpl.title);
      setDocBody(tpl.body);
    } else {
      const firstApprovedId = approvedPlans[0]?.plan.id ?? "";
      setSelectedPlanId(firstApprovedId);
      const planDetails = approvedPlans[0];
      if (planDetails) {
        const tpl = buildContractDocument({
          clinic: clinicInfo,
          patient,
          professional: resolvePlanDentistInfo(planDetails.plan.dentist_id),
          planDetails,
        });
        setDocTitle(tpl.title);
        setDocBody(tpl.body);
      } else {
        setDocTitle(`Contrato Odontológico — ${patient.full_name}`);
        setDocBody("");
      }
    }
  };

  const handleSubmitDocument = async () => {
    if (!dialogType) return;
    setFormError(null);

    try {
      let payload: CreatePatientDocumentInput;

      if (dialogType === "receituario") {
        const items: PrescriptionLineItem[] = rxRows.map((row) => ({
          medication: row.medication.trim(),
          dosage: row.dosage.trim(),
          duration: row.duration.trim() || undefined,
          instructions: row.instructions.trim() || undefined,
        }));
        const invalidRow = items.find(
          (item) => item.medication.length < 2 || item.dosage.length < 2,
        );
        if (items.length === 0 || invalidRow) {
          setFormError("Preencha medicamento e posologia em todos os itens do receituário.");
          return;
        }
        const finalTemplate = buildPrescriptionDocument({
          clinic: clinicInfo,
          patient,
          professional: professionalInfo,
          items,
          notes: rxNotes,
        });
        payload = {
          type: "receituario",
          title: docTitle.trim() || finalTemplate.title,
          body: bodyManuallyEdited ? docBody : finalTemplate.body,
          metadata: {
            prescription_items: items,
          },
        };
      } else if (dialogType === "atestado") {
        const parsedDays = certDays.trim() ? Number(certDays) : undefined;
        if (certDays.trim() && (!Number.isInteger(parsedDays) || (parsedDays ?? 0) < 1)) {
          setFormError("Informe uma quantidade inteira positiva de dias.");
          return;
        }
        if (certCid.trim() && !certCidAuthorized) {
          setFormError("A inclusão do CID no atestado exige autorização expressa do paciente.");
          return;
        }
        const finalTemplate = buildCertificateDocument({
          clinic: clinicInfo,
          patient,
          professional: professionalInfo,
          days: parsedDays,
          period: certPeriod,
          cidCode: certCid,
          cidAuthorized: certCidAuthorized,
          notes: certNotes,
        });
        payload = {
          type: "atestado",
          title: docTitle.trim() || finalTemplate.title,
          body: bodyManuallyEdited ? docBody : finalTemplate.body,
          metadata: {
            certificate_days: parsedDays,
            certificate_period: certPeriod.trim() || undefined,
            cid_code: certCid.trim() ? certCid.trim().toUpperCase() : undefined,
            cid_authorized: certCid.trim() ? certCidAuthorized : undefined,
          },
        };
      } else if (dialogType === "tcle") {
        if (tcleProcedure.trim().length < 3) {
          setFormError("Descreva o procedimento previsto para o TCLE (mín. 3 caracteres).");
          return;
        }
        const finalTemplate = buildTcleDocument({
          clinic: clinicInfo,
          patient,
          professional: professionalInfo,
          procedureSummary: tcleProcedure,
          risksAndCare: tcleRisks,
        });
        payload = {
          type: "tcle",
          title: docTitle.trim() || finalTemplate.title,
          body: bodyManuallyEdited ? docBody : finalTemplate.body,
        };
      } else {
        if (!selectedPlanId) {
          setFormError("Selecione um plano de tratamento aprovado para gerar o contrato.");
          return;
        }
        const planDetails = approvedPlans.find((entry) => entry.plan.id === selectedPlanId);
        if (!planDetails) {
          setFormError("Plano selecionado não está aprovado.");
          return;
        }
        const finalTemplate = buildContractDocument({
          clinic: clinicInfo,
          patient,
          professional: resolvePlanDentistInfo(planDetails.plan.dentist_id),
          planDetails,
        });
        payload = {
          type: "contrato",
          treatment_plan_id: selectedPlanId,
          title: docTitle.trim() || finalTemplate.title,
          body: bodyManuallyEdited ? docBody : finalTemplate.body,
        };
      }

      await createMutation.mutateAsync(payload);
      toast.success(`${DOCUMENT_TYPE_LABELS[dialogType]} emitido com sucesso.`);
      setDialogType(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível emitir o documento.");
    }
  };

  const filteredDocuments = useMemo(() => {
    if (filterType === "all") return documents;
    return documents.filter((doc) => doc.type === filterType);
  }, [documents, filterType]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-text-strong">
            Documentos Clínicos e Contratos A4
          </h2>
          <p className="text-sm text-muted-foreground">
            Emissão imutável de receituários, atestados, termos de consentimento (TCLE) e contratos
            vinculados a planos aprovados.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canClinical && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openDocumentDialog("receituario")}
              >
                <Pill className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Emitir Receituário
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openDocumentDialog("atestado")}
              >
                <FileCheck2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Emitir Atestado
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openDocumentDialog("tcle")}
              >
                <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Emitir TCLE
              </Button>
            </>
          )}
          {canContract && (
            <Button type="button" size="sm" onClick={() => openDocumentDialog("contrato")}>
              <FileSignature className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Emitir Contrato
            </Button>
          )}
        </div>
      </div>

      {!canClinical && (
        <Alert className="border-primary/30 bg-primary-50/60 text-primary-800">
          <Lock className="h-4 w-4" aria-hidden="true" />
          <AlertDescription className="text-xs">
            Perfil administrativo: visualização e emissão restritas a contratos de planos aprovados.
            Receituários, atestados e TCLEs são exclusivos de dentistas com CRO.
          </AlertDescription>
        </Alert>
      )}

      {canClinical && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filtrar por tipo"
        >
          {(["all", "receituario", "atestado", "tcle", "contrato"] as const).map((typeKey) => (
            <Button
              key={typeKey}
              type="button"
              size="sm"
              variant={filterType === typeKey ? "default" : "outline"}
              onClick={() => setFilterType(typeKey)}
            >
              {typeKey === "all" ? `Todos (${documents.length})` : DOCUMENT_TYPE_LABELS[typeKey]}
            </Button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          Carregando documentos do paciente...
        </div>
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          title="Nenhum documento emitido"
          description={
            canClinical
              ? "Emita receituários, atestados, TCLEs ou contratos de planos aprovados acima."
              : "Emita um contrato vinculado a um plano de tratamento aprovado deste paciente."
          }
        />
      ) : (
        <div className="grid gap-4">
          {filteredDocuments.map((doc) => {
            const author =
              sharedDemoDirectoryStore.findUserById(doc.clinic_id, doc.author_id) ??
              DEMO_USERS.find((u) => u.id === doc.author_id);

            return (
              <Card key={doc.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{DOCUMENT_TYPE_LABELS[doc.type]}</Badge>
                      <Badge variant="outline" className="gap-1 text-[11px]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Imutável
                      </Badge>
                    </div>
                    <CardTitle className="text-base">{doc.title}</CardTitle>
                    <CardDescription className="text-xs">
                      Emitido em {formatISODateTimeBR(doc.created_at)} por{" "}
                      {author?.full_name ?? "Profissional"}
                      {author?.cro ? ` (${author.cro})` : ""}
                    </CardDescription>
                  </div>

                  <Button asChild size="sm" variant="outline">
                    <Link to={`/documentos/${doc.id}/imprimir`}>
                      <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                      Imprimir A4
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  <p className="line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">
                    {doc.body}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dialog de emissão de documento */}
      <Dialog
        open={dialogType !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDialogType(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {dialogType ? `Emitir ${DOCUMENT_TYPE_LABELS[dialogType]}` : "Emitir documento"}
            </DialogTitle>
            <DialogDescription>
              Os documentos emitidos ficam registrados de forma imutável na ficha do paciente com
              layout pronto para impressão A4.
            </DialogDescription>
          </DialogHeader>

          {dialogType && (
            <div className="space-y-4">
              {dialogType === "receituario" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Medicamentos prescritos
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const next = [...rxRows, emptyPrescriptionRow()];
                        setRxRows(next);
                        regenerateTemplate("receituario", { rxRows: next });
                      }}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                      Adicionar medicamento
                    </Button>
                  </div>

                  {rxRows.map((row, idx) => (
                    <div
                      key={row.rowKey}
                      className="space-y-2 rounded-lg border border-border bg-muted/20 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-text-strong">
                          Item #{idx + 1}
                        </span>
                        {rxRows.length > 1 && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remover medicamento ${idx + 1}`}
                            onClick={() => {
                              const next = rxRows.filter((_, i) => i !== idx);
                              setRxRows(next);
                              regenerateTemplate("receituario", { rxRows: next });
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor={`rx-med-${idx}`}>Medicamento *</Label>
                          <Input
                            id={`rx-med-${idx}`}
                            value={row.medication}
                            placeholder="Ex.: Amoxicilina 500mg"
                            onChange={(e) => {
                              const next = rxRows.map((item, i) =>
                                i === idx ? { ...item, medication: e.target.value } : item,
                              );
                              setRxRows(next);
                              regenerateTemplate("receituario", { rxRows: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`rx-dosage-${idx}`}>Posologia *</Label>
                          <Input
                            id={`rx-dosage-${idx}`}
                            value={row.dosage}
                            placeholder="Ex.: 1 cápsula a cada 8 horas"
                            onChange={(e) => {
                              const next = rxRows.map((item, i) =>
                                i === idx ? { ...item, dosage: e.target.value } : item,
                              );
                              setRxRows(next);
                              regenerateTemplate("receituario", { rxRows: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`rx-duration-${idx}`}>Duração</Label>
                          <Input
                            id={`rx-duration-${idx}`}
                            value={row.duration}
                            placeholder="Ex.: 7 dias"
                            onChange={(e) => {
                              const next = rxRows.map((item, i) =>
                                i === idx ? { ...item, duration: e.target.value } : item,
                              );
                              setRxRows(next);
                              regenerateTemplate("receituario", { rxRows: next });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`rx-instructions-${idx}`}>Orientações</Label>
                          <Input
                            id={`rx-instructions-${idx}`}
                            value={row.instructions}
                            placeholder="Ex.: Tomar após as refeições"
                            onChange={(e) => {
                              const next = rxRows.map((item, i) =>
                                i === idx ? { ...item, instructions: e.target.value } : item,
                              );
                              setRxRows(next);
                              regenerateTemplate("receituario", { rxRows: next });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="space-y-1.5">
                    <Label htmlFor="rx-notes">Observações gerais (opcional)</Label>
                    <Input
                      id="rx-notes"
                      value={rxNotes}
                      placeholder="Ex.: Retornar se houver dor persistente."
                      onChange={(e) => {
                        setRxNotes(e.target.value);
                        regenerateTemplate("receituario", { rxNotes: e.target.value });
                      }}
                    />
                  </div>
                </div>
              )}

              {dialogType === "atestado" && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="cert-days">Dias de afastamento</Label>
                      <Input
                        id="cert-days"
                        type="number"
                        min={1}
                        max={90}
                        value={certDays}
                        onChange={(e) => {
                          setCertDays(e.target.value);
                          regenerateTemplate("atestado", { certDays: e.target.value });
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cert-period">Período / Horário (opcional)</Label>
                      <Input
                        id="cert-period"
                        value={certPeriod}
                        placeholder="Ex.: Período da manhã (08h às 10h)"
                        onChange={(e) => {
                          setCertPeriod(e.target.value);
                          regenerateTemplate("atestado", { certPeriod: e.target.value });
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="cert-cid">Código CID-10 (opcional)</Label>
                      <Input
                        id="cert-cid"
                        value={certCid}
                        placeholder="Ex.: K04.0"
                        onChange={(e) => {
                          setCertCid(e.target.value);
                          regenerateTemplate("atestado", { certCid: e.target.value });
                        }}
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <div className="flex items-start gap-2">
                        <Checkbox
                          id="cert-cid-auth"
                          checked={certCidAuthorized}
                          onCheckedChange={(checked) => {
                            const next = checked === true;
                            setCertCidAuthorized(next);
                            regenerateTemplate("atestado", { certCidAuthorized: next });
                          }}
                        />
                        <Label
                          htmlFor="cert-cid-auth"
                          className="cursor-pointer text-xs leading-snug"
                        >
                          Paciente autorizou expressamente exibir o CID no atestado
                        </Label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cert-notes">Observações (opcional)</Label>
                    <Input
                      id="cert-notes"
                      value={certNotes}
                      onChange={(e) => {
                        setCertNotes(e.target.value);
                        regenerateTemplate("atestado", { certNotes: e.target.value });
                      }}
                    />
                  </div>
                </div>
              )}

              {dialogType === "tcle" && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="tcle-procedure">Procedimento / Tratamento previsto *</Label>
                    <Input
                      id="tcle-procedure"
                      value={tcleProcedure}
                      placeholder="Ex.: Exodontia de terceiro molar inferior (dente 48)"
                      onChange={(e) => {
                        setTcleProcedure(e.target.value);
                        regenerateTemplate("tcle", { tcleProcedure: e.target.value });
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tcle-risks">Riscos, alternativas e cuidados (opcional)</Label>
                    <Textarea
                      id="tcle-risks"
                      rows={3}
                      value={tcleRisks}
                      placeholder="Deixe em branco para usar o texto padrão de riscos e cuidados pós-operatórios."
                      onChange={(e) => {
                        setTcleRisks(e.target.value);
                        regenerateTemplate("tcle", { tcleRisks: e.target.value });
                      }}
                    />
                  </div>
                </div>
              )}

              {dialogType === "contrato" && (
                <div className="space-y-3">
                  {approvedPlans.length === 0 ? (
                    <Alert variant="destructive">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      <AlertDescription className="text-xs">
                        Este paciente ainda não possui plano de tratamento aprovado.{" "}
                        <Link to={`/pacientes/${patient.id}/planos`} className="underline">
                          Abrir planos e orçamentos
                        </Link>
                        .
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="contract-plan-select">Plano de tratamento aprovado *</Label>
                      <Select
                        value={selectedPlanId}
                        onValueChange={(value) => {
                          setSelectedPlanId(value);
                          setBodyManuallyEdited(false);
                          regenerateTemplate("contrato", { selectedPlanId: value }, true);
                        }}
                      >
                        <SelectTrigger id="contract-plan-select">
                          <SelectValue placeholder="Selecione um plano aprovado" />
                        </SelectTrigger>
                        <SelectContent>
                          {approvedPlans.map((entry) => (
                            <SelectItem key={entry.plan.id} value={entry.plan.id}>
                              {entry.plan.title ??
                                `Plano de ${formatISODateTimeBR(entry.plan.created_at)}`}{" "}
                              — {formatCentsToBRL(entry.plan.total_cents)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="doc-title-input">Título do documento *</Label>
                <Input
                  id="doc-title-input"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="doc-body-textarea">Texto do documento (A4) *</Label>
                  {bodyManuallyEdited && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setBodyManuallyEdited(false);
                        regenerateTemplate(dialogType, undefined, true);
                      }}
                    >
                      Restaurar modelo padrão
                    </Button>
                  )}
                </div>
                <Textarea
                  id="doc-body-textarea"
                  rows={8}
                  value={docBody}
                  onChange={(e) => {
                    setDocBody(e.target.value);
                    setBodyManuallyEdited(true);
                  }}
                  className="font-mono text-xs"
                />
              </div>

              {formError && (
                <Alert variant="destructive" role="alert">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={createMutation.isPending}
              onClick={() => setDialogType(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={
                createMutation.isPending ||
                (dialogType === "contrato" && approvedPlans.length === 0)
              }
              onClick={handleSubmitDocument}
            >
              <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {createMutation.isPending ? "Emitindo..." : "Emitir documento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
