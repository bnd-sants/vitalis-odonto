import { useMemo, useState, type FormEvent } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ClipboardPlus, History, Layers } from "lucide-react";
import { toast } from "sonner";
import type { OdontogramRecord, ToothCondition, ToothFDI, ToothFace } from "@/shared/types/domain";
import { calculateAgeYears, formatISODateTimeBR } from "@/shared/lib/date";
import { DEMO_USERS } from "@/features/auth";
import type { PatientOutletContext } from "@/features/clinical";
import {
  getDefaultDentitionForAge,
  getToothMetadata,
  resolveFaceLabel,
  type DentitionMode,
} from "@/features/odontogram/lib/fdi";
import {
  ALL_TOOTH_CONDITIONS,
  ODONTOGRAM_VISUAL_META,
  defaultProcedureLabelForRecord,
  getConditionScopeRequirement,
  validateOdontogramScope,
  type PreliminaryPlanItem,
} from "@/features/odontogram/lib/odontogram-rules";
import {
  useAddOdontogramRecordMutation,
  useAddPreliminaryPlanItemMutation,
  useCloseOdontogramRecordMutation,
  useOdontogramRecordsQuery,
  usePreliminaryPlanItemsQuery,
} from "@/features/odontogram/hooks/use-odontogram";
import { usePatientTreatmentPlansQuery } from "@/features/treatment-plans";
import { OdontogramCanvas } from "@/features/odontogram/components/OdontogramCanvas";
import { FaceSelector } from "@/features/odontogram/components/FaceSelector";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface OdontogramPageProps {
  onEmitPreliminaryPlanItem?: (item: PreliminaryPlanItem) => void;
}

export function OdontogramPage({ onEmitPreliminaryPlanItem }: OdontogramPageProps = {}) {
  const { patient } = useOutletContext<PatientOutletContext>();
  const initialDentition = getDefaultDentitionForAge(calculateAgeYears(patient.birth_date));

  const [dentition, setDentition] = useState<DentitionMode>(initialDentition);
  const [selectedTooth, setSelectedTooth] = useState<ToothFDI>(
    (initialDentition === "decidua" ? "55" : "16") as ToothFDI,
  );
  const [condition, setCondition] = useState<ToothCondition>("cariado");
  const [wholeTooth, setWholeTooth] = useState<boolean>(false);
  const [selectedFaces, setSelectedFaces] = useState<ToothFace[]>(["O/I"]);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: records = [], isLoading: loadingRecords } = useOdontogramRecordsQuery(patient.id);
  const { data: preliminaryItems = [] } = usePreliminaryPlanItemsQuery(patient.id);
  const { data: patientPlans = [] } = usePatientTreatmentPlansQuery(patient.id);
  const addRecordMutation = useAddOdontogramRecordMutation(patient.id);
  const closeRecordMutation = useCloseOdontogramRecordMutation(patient.id);
  const addPlanItemMutation = useAddPreliminaryPlanItemMutation(patient.id);

  const toothMeta = useMemo(() => getToothMetadata(selectedTooth), [selectedTooth]);

  const activePlanOverlayItems = useMemo(
    () =>
      patientPlans.flatMap((bundle) =>
        bundle.items
          .filter(
            (item) =>
              Boolean(item.tooth_fdi) &&
              (item.status === "planejado" || item.status === "em_execucao"),
          )
          .map((item) => ({
            id: item.id,
            plan_id: bundle.plan.id,
            tooth_fdi: item.tooth_fdi as ToothFDI,
            faces: item.faces,
            procedure_label: item.procedure_name,
            odontogram_record_id: item.odontogram_record_id,
            statusLabel: item.status === "em_execucao" ? "Em execução" : "No plano",
          })),
      ),
    [patientPlans],
  );

  // Canonical planned overlay (P1-02): active plan items + any preliminary items still awaiting import.
  const canonicalOverlayItems = useMemo(() => {
    const planRecordIds = new Set(
      activePlanOverlayItems
        .map((i) => i.odontogram_record_id)
        .filter((v): v is string => Boolean(v)),
    );
    const pendingPrelim = preliminaryItems.filter(
      (p) => !p.odontogram_record_id || !planRecordIds.has(p.odontogram_record_id),
    );
    return [
      ...activePlanOverlayItems.map((i) => ({
        id: i.id,
        tooth_fdi: i.tooth_fdi,
        faces: i.faces,
        procedure_label: i.procedure_label,
        badge: i.statusLabel,
      })),
      ...pendingPrelim.map((p) => ({
        id: p.id,
        tooth_fdi: p.tooth_fdi,
        faces: p.faces,
        procedure_label: p.procedure_label,
        badge: "Preliminar",
      })),
    ];
  }, [activePlanOverlayItems, preliminaryItems]);

  const toothHistory = useMemo(
    () => records.filter((r) => r.tooth_fdi === selectedTooth),
    [records, selectedTooth],
  );
  const activeToothRecords = useMemo(() => toothHistory.filter((r) => r.active), [toothHistory]);
  const plannedForTooth = useMemo(
    () => canonicalOverlayItems.filter((item) => item.tooth_fdi === selectedTooth),
    [canonicalOverlayItems, selectedTooth],
  );

  const resolveAuthor = (userId: string) => {
    const found = DEMO_USERS.find((u) => u.id === userId);
    return found ? found.full_name : "Dentista";
  };

  const handleDentitionChange = (nextMode: DentitionMode) => {
    setDentition(nextMode);
    if (nextMode === "decidua" && toothMeta.dentition === "permanente") {
      setSelectedTooth("55" as ToothFDI);
    } else if (nextMode === "permanente" && toothMeta.dentition === "decidua") {
      setSelectedTooth("16" as ToothFDI);
    }
  };

  const handleConditionChange = (nextCondition: ToothCondition) => {
    setCondition(nextCondition);
    setFormError(null);
    const req = getConditionScopeRequirement(nextCondition);
    if (req === "whole_tooth") {
      setWholeTooth(true);
      setSelectedFaces([]);
    } else if (req === "faces") {
      setWholeTooth(false);
      if (selectedFaces.length === 0) {
        setSelectedFaces(["O/I"]);
      }
    }
  };

  const handleToggleFace = (face: ToothFace) => {
    setFormError(null);
    setSelectedFaces((prev) =>
      prev.includes(face) ? prev.filter((item) => item !== face) : [...prev, face],
    );
  };

  const handleAddFinding = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const effectiveWholeTooth =
      getConditionScopeRequirement(condition) === "whole_tooth"
        ? true
        : getConditionScopeRequirement(condition) === "faces"
          ? false
          : wholeTooth;
    const effectiveFaces = effectiveWholeTooth ? [] : selectedFaces;

    const validation = validateOdontogramScope(condition, effectiveWholeTooth, effectiveFaces);
    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    try {
      await addRecordMutation.mutateAsync({
        tooth_fdi: selectedTooth,
        whole_tooth: effectiveWholeTooth,
        faces: effectiveFaces,
        state: condition,
        notes,
      });
      setNotes("");
      toast.success(
        `${ODONTOGRAM_VISUAL_META[condition].label} registrado no dente ${selectedTooth}.`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível registrar o achado.");
    }
  };

  const handleAddRecordToPlan = async (record: OdontogramRecord) => {
    try {
      const emitted = await addPlanItemMutation.mutateAsync({
        odontogram_record_id: record.id,
        tooth_fdi: record.tooth_fdi,
        faces: record.faces,
        source_state: record.state,
        procedure_label: defaultProcedureLabelForRecord(
          record.state,
          record.tooth_fdi,
          record.faces,
        ),
        notes: record.notes,
      });
      onEmitPreliminaryPlanItem?.(emitted);
      toast.success(`Item adicionado ao plano preliminar (${emitted.procedure_label}).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao adicionar ao plano.");
    }
  };

  const handleCloseRecord = async (recordId: string) => {
    try {
      await closeRecordMutation.mutateAsync(recordId);
      toast.success("Achado encerrado preservando o histórico.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao encerrar achado.");
    }
  };

  const formatFacesList = (faces: readonly ToothFace[], whole: boolean): string => {
    if (whole || faces.length === 0) return "Dente inteiro";
    return faces.map((f) => resolveFaceLabel(selectedTooth, f).code).join(", ");
  };

  const scopeReq = getConditionScopeRequirement(condition);

  return (
    <div className="space-y-6">
      <div>
        {loadingRecords ? (
          <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
            Carregando odontograma...
          </div>
        ) : (
          <OdontogramCanvas
            dentition={dentition}
            onDentitionChange={handleDentitionChange}
            selectedTooth={selectedTooth}
            onSelectTooth={(code) => {
              setSelectedTooth(code);
              setFormError(null);
            }}
            records={records}
            preliminaryPlanItems={canonicalOverlayItems}
          />
        )}
      </div>

      <aside aria-label="Detalhes do dente selecionado" className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  Dente {selectedTooth} — {toothMeta.name}
                </CardTitle>
                <CardDescription>
                  Dentição {toothMeta.dentition} · faces: V,{" "}
                  {resolveFaceLabel(selectedTooth, "L/P").code}, M, D,{" "}
                  {resolveFaceLabel(selectedTooth, "O/I").code}
                </CardDescription>
              </div>
              <Badge variant="outline">Q{toothMeta.quadrant}</Badge>
            </div>
          </CardHeader>

          <CardContent className="grid gap-6 lg:grid-cols-2">
            {/* Coluna 1: Registrar nova condição */}
            <form onSubmit={handleAddFinding} className="space-y-3" noValidate>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Registrar condição clínica
              </h3>

              <div className="space-y-1.5">
                <Label htmlFor="odontogram-condition">Condição</Label>
                <Select
                  value={condition}
                  onValueChange={(val) => handleConditionChange(val as ToothCondition)}
                >
                  <SelectTrigger id="odontogram-condition">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_TOOTH_CONDITIONS.map((cond) => (
                      <SelectItem key={cond} value={cond}>
                        {ODONTOGRAM_VISUAL_META[cond].label} [
                        {ODONTOGRAM_VISUAL_META[cond].shortCode}]
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {scopeReq === "either" && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={wholeTooth ? "secondary" : "outline"}
                    aria-pressed={wholeTooth}
                    onClick={() => {
                      setWholeTooth(true);
                      setSelectedFaces([]);
                    }}
                  >
                    Dente inteiro
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={!wholeTooth ? "secondary" : "outline"}
                    aria-pressed={!wholeTooth}
                    onClick={() => {
                      setWholeTooth(false);
                      if (selectedFaces.length === 0) setSelectedFaces(["O/I"]);
                    }}
                  >
                    Por faces
                  </Button>
                </div>
              )}

              {scopeReq === "whole_tooth" ? (
                <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Escopo automático: <strong>Dente inteiro</strong> (sem faces).
                </p>
              ) : !wholeTooth ? (
                <FaceSelector
                  toothFdi={selectedTooth}
                  selectedFaces={selectedFaces}
                  onToggleFace={handleToggleFace}
                />
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="odontogram-notes">Observações (opcional)</Label>
                <Input
                  id="odontogram-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Lesão oclusal média, sensibilidade..."
                />
              </div>

              {formError && (
                <Alert variant="destructive" role="alert">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full" disabled={addRecordMutation.isPending}>
                <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {addRecordMutation.isPending ? "Salvando..." : "Registrar no odontograma"}
              </Button>
            </form>

            {/* Coluna 2: Achados ativos, Overlay e Histórico */}
            <div className="space-y-5 border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              {/* Achados ativos */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Achados ativos ({activeToothRecords.length})
                </h3>
                {activeToothRecords.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                    Nenhum achado clínico ativo neste dente.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {activeToothRecords.map((rec) => (
                      <li
                        key={rec.id}
                        className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-text-strong">
                            {ODONTOGRAM_VISUAL_META[rec.state].label} ·{" "}
                            {formatFacesList(rec.faces, rec.whole_tooth)}
                          </span>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {ODONTOGRAM_VISUAL_META[rec.state].shortCode}
                          </Badge>
                        </div>
                        {rec.notes && <p className="mt-1 text-muted-foreground">{rec.notes}</p>}
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            disabled={addPlanItemMutation.isPending}
                            onClick={() => handleAddRecordToPlan(rec)}
                          >
                            <ClipboardPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                            Adicionar ao plano
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={closeRecordMutation.isPending}
                            onClick={() => handleCloseRecord(rec.id)}
                          >
                            Encerrar
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Overlay de itens planejados */}
              <div className="space-y-2 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Layers className="h-3.5 w-3.5 text-warning-700" aria-hidden="true" />
                    Overlay planejado ({plannedForTooth.length})
                  </h3>
                  <Badge variant="outline" className="text-[10px]">
                    Total paciente: {canonicalOverlayItems.length}
                  </Badge>
                </div>
                {plannedForTooth.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Use “Adicionar ao plano” nos achados ativos para enviar itens ao orçamento sem
                    alterar o diagnóstico.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {plannedForTooth.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-md border border-warning/40 bg-warning-50/50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-text-strong">
                            {item.procedure_label}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {item.badge}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground">
                          Dente {item.tooth_fdi} ·{" "}
                          {formatFacesList(item.faces, item.faces.length === 0)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {canonicalOverlayItems.length > 0 && (
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link to="../planos">Abrir planos e orçamento</Link>
                  </Button>
                )}
              </div>

              {/* Histórico do dente */}
              <div className="space-y-2 border-t border-border pt-4">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Histórico completo ({toothHistory.length})
                </h3>
                {toothHistory.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sem registros anteriores.</p>
                ) : (
                  <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {toothHistory.map((rec) => (
                      <li
                        key={rec.id}
                        className="rounded-md border border-border/70 px-2.5 py-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-1 font-medium text-text-strong">
                          <span>
                            {ODONTOGRAM_VISUAL_META[rec.state].label} (
                            {formatFacesList(rec.faces, rec.whole_tooth)})
                          </span>
                          <span
                            className={rec.active ? "text-success-700" : "text-muted-foreground"}
                          >
                            {rec.active ? "Ativo" : "Encerrado"}
                          </span>
                        </div>
                        <div className="text-muted-foreground">
                          {resolveAuthor(rec.created_by)} · {formatISODateTimeBR(rec.created_at)}
                          {rec.ended_at ? ` · Fim: ${formatISODateTimeBR(rec.ended_at)}` : ""}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
