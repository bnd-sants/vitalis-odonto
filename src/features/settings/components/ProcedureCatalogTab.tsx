import { useMemo, useState, type FormEvent } from "react";
import { ClipboardList, Edit2, FlaskConical, Plus, Search } from "lucide-react";
import {
  DEFAULT_PROCEDURE_SPECIALTIES,
  type CatalogProcedureRecord,
} from "@/shared/api/demo-catalog-store";
import { formatCentsToBRL, parseBRLToCents } from "@/shared/lib/money";
import { StatusPill } from "@/shared/components/StatusPill";
import {
  useCreateCatalogProcedureMutation,
  useSettingsCatalogQuery,
  useUpdateCatalogProcedureMutation,
} from "@/features/settings/hooks/use-settings";
import { catalogProcedureInputSchema } from "@/features/settings/schemas/settings.schema";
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

const DURATION_OPTIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240] as const;

function formatCentsToEditableBRL(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole},${frac}`;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function ProcedureCatalogTab() {
  const catalogQuery = useSettingsCatalogQuery(true);
  const createProcedure = useCreateCatalogProcedureMutation();
  const updateProcedure = useUpdateCatalogProcedureMutation();

  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProc, setEditingProc] = useState<CatalogProcedureRecord | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [specialty, setSpecialty] = useState<string>(DEFAULT_PROCEDURE_SPECIALTIES[0]);
  const [priceInput, setPriceInput] = useState("");
  const [costInput, setCostInput] = useState("0,00");
  const [durationMin, setDurationMin] = useState<number>(30);
  const [requiresTooth, setRequiresTooth] = useState(false);
  const [requiresFaces, setRequiresFaces] = useState(false);
  const [triggersLab, setTriggersLab] = useState(false);
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const procedures = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);
  const filteredProcedures = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return procedures.filter((proc) => {
      if (!showInactive && !proc.active) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return (
        proc.code.toLowerCase().includes(needle) ||
        proc.name.toLowerCase().includes(needle) ||
        proc.specialty.toLowerCase().includes(needle)
      );
    });
  }, [procedures, search, showInactive]);

  function openNewDialog() {
    setEditingProc(null);
    setCode("");
    setName("");
    setSpecialty(DEFAULT_PROCEDURE_SPECIALTIES[0]);
    setPriceInput("");
    setCostInput("0,00");
    setDurationMin(30);
    setRequiresTooth(false);
    setRequiresFaces(false);
    setTriggersLab(false);
    setActive(true);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEditDialog(proc: CatalogProcedureRecord) {
    setEditingProc(proc);
    setCode(proc.code);
    setName(proc.name);
    setSpecialty(proc.specialty);
    setPriceInput(formatCentsToEditableBRL(proc.default_price_cents));
    setCostInput(formatCentsToEditableBRL(proc.cost_cents));
    setDurationMin(proc.default_duration_min);
    setRequiresTooth(proc.requires_tooth);
    setRequiresFaces(proc.requires_faces);
    setTriggersLab(proc.triggers_prosthesis_lab);
    setActive(proc.active);
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const priceCents = parseBRLToCents(priceInput);
    if (priceCents === null || priceCents <= 0) {
      setFormError("Informe um preço padrão válido em reais maior que zero (ex.: 220,00).");
      return;
    }

    const costCents = parseBRLToCents(costInput || "0");
    if (costCents === null) {
      setFormError("Informe um custo operacional válido em reais (ex.: 35,00 ou 0,00).");
      return;
    }

    const parsed = catalogProcedureInputSchema.safeParse({
      code,
      name,
      specialty,
      default_price_cents: priceCents,
      cost_cents: costCents,
      default_duration_min: durationMin,
      requires_tooth: requiresTooth,
      requires_faces: requiresTooth ? requiresFaces : false,
      triggers_prosthesis_lab: triggersLab,
      active,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Dados do procedimento inválidos.");
      return;
    }

    try {
      if (editingProc) {
        await updateProcedure.mutateAsync({ procedureId: editingProc.id, input: parsed.data });
      } else {
        await createProcedure.mutateAsync(parsed.data);
      }
      setBannerError(null);
      setDialogOpen(false);
    } catch (error) {
      setFormError(extractErrorMessage(error, "Não foi possível salvar o procedimento."));
    }
  }

  async function handleToggleActive(proc: CatalogProcedureRecord) {
    setBannerError(null);
    try {
      await updateProcedure.mutateAsync({
        procedureId: proc.id,
        input: {
          code: proc.code,
          name: proc.name,
          specialty: proc.specialty,
          default_price_cents: proc.default_price_cents,
          cost_cents: proc.cost_cents,
          default_duration_min: proc.default_duration_min,
          requires_tooth: proc.requires_tooth,
          requires_faces: proc.requires_faces,
          triggers_prosthesis_lab: proc.triggers_prosthesis_lab,
          active: !proc.active,
        },
      });
    } catch (error) {
      setBannerError(
        extractErrorMessage(error, "Não foi possível atualizar o status do procedimento."),
      );
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="h-5 w-5 text-primary" aria-hidden="true" />
            Catálogo de Procedimentos da Clínica
          </CardTitle>
          <CardDescription>
            Configure preços padrão, custo operacional/lab (usado em comissões), duração e gatilho
            de prótese. Sem exclusão física — desative procedimentos obsoletos.
          </CardDescription>
        </div>
        <Button type="button" size="sm" onClick={openNewDialog}>
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Novo procedimento
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {bannerError ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            {bannerError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Buscar procedimento no catálogo"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por código, nome ou especialidade..."
              className="pl-8"
            />
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="catalog-show-inactive"
              checked={showInactive}
              onCheckedChange={(checked) => setShowInactive(checked === true)}
            />
            <Label htmlFor="catalog-show-inactive" className="cursor-pointer text-xs font-normal">
              Exibir procedimentos inativos
            </Label>
          </div>
        </div>

        {catalogQuery.isLoading ? (
          <p className="text-sm text-slate-500">Carregando catálogo...</p>
        ) : filteredProcedures.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum procedimento encontrado.</p>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código / Procedimento</TableHead>
                  <TableHead>Especialidade</TableHead>
                  <TableHead className="text-right">Preço padrão</TableHead>
                  <TableHead className="text-right">Custo op./lab</TableHead>
                  <TableHead className="text-right">Duração</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProcedures.map((proc) => (
                  <TableRow key={proc.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                            {proc.code}
                          </span>
                          <span className="font-medium text-slate-900">{proc.name}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                          {proc.requires_tooth ? <span>Dente FDI</span> : null}
                          {proc.requires_faces ? <span>· Faces</span> : null}
                          {proc.triggers_prosthesis_lab ? (
                            <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                              <FlaskConical className="h-3 w-3" aria-hidden="true" />
                              Laboratório / Prótese
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-slate-700">{proc.specialty}</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-slate-900">
                      {formatCentsToBRL(proc.default_price_cents)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-700">
                      {formatCentsToBRL(proc.cost_cents)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-slate-600">
                      {proc.default_duration_min} min
                    </TableCell>
                    <TableCell>
                      <StatusPill status={proc.active ? "ativo" : "inativo"} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Editar ${proc.name}`}
                          onClick={() => openEditDialog(proc)}
                        >
                          <Edit2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`${proc.active ? "Desativar" : "Reativar"} ${proc.name}`}
                          disabled={updateProcedure.isPending}
                          onClick={() => void handleToggleActive(proc)}
                        >
                          {proc.active ? "Desativar" : "Reativar"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingProc ? "Editar procedimento" : "Novo procedimento no catálogo"}
            </DialogTitle>
            <DialogDescription>
              Valores em reais são convertidos e armazenados exclusivamente em centavos inteiros.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(event) => void handleSave(event)} className="space-y-4">
            {formError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {formError}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="proc-code">Código</Label>
                <Input
                  id="proc-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="Ex.: ORTO-MNT"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proc-specialty">Especialidade</Label>
                <Select value={specialty} onValueChange={setSpecialty}>
                  <SelectTrigger id="proc-specialty" aria-label="Especialidade">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEFAULT_PROCEDURE_SPECIALTIES.map((spec) => (
                      <SelectItem key={spec} value={spec}>
                        {spec}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proc-name">Nome do procedimento</Label>
              <Input
                id="proc-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Manutenção ortodôntica mensal"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="proc-price">Preço padrão (R$)</Label>
                <Input
                  id="proc-price"
                  inputMode="decimal"
                  value={priceInput}
                  onChange={(event) => setPriceInput(event.target.value)}
                  placeholder="Ex.: 250,00"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proc-cost">Custo op./lab (R$)</Label>
                <Input
                  id="proc-cost"
                  inputMode="decimal"
                  value={costInput}
                  onChange={(event) => setCostInput(event.target.value)}
                  placeholder="Ex.: 45,00"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proc-duration">Duração padrão</Label>
                <Select
                  value={String(durationMin)}
                  onValueChange={(value) => setDurationMin(Number(value))}
                >
                  <SelectTrigger id="proc-duration" aria-label="Duração padrão">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DURATION_OPTIONS.map((minutes) => (
                      <SelectItem key={minutes} value={String(minutes)}>
                        {minutes} min
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-slate-200 p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="proc-requires-tooth"
                  checked={requiresTooth}
                  onCheckedChange={(checked) => {
                    const next = checked === true;
                    setRequiresTooth(next);
                    if (!next) {
                      setRequiresFaces(false);
                    }
                  }}
                />
                <Label htmlFor="proc-requires-tooth" className="cursor-pointer font-normal">
                  Exige identificação de dente (FDI)
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="proc-requires-faces"
                  checked={requiresFaces}
                  disabled={!requiresTooth}
                  onCheckedChange={(checked) => setRequiresFaces(checked === true)}
                />
                <Label htmlFor="proc-requires-faces" className="cursor-pointer font-normal">
                  Exige seleção de faces do dente
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="proc-triggers-lab"
                  checked={triggersLab}
                  onCheckedChange={(checked) => setTriggersLab(checked === true)}
                />
                <Label htmlFor="proc-triggers-lab" className="cursor-pointer font-normal">
                  Dispara solicitação para Laboratório / Prótese
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="proc-active"
                  checked={active}
                  onCheckedChange={(checked) => setActive(checked === true)}
                />
                <Label htmlFor="proc-active" className="cursor-pointer font-normal">
                  Procedimento ativo para novos orçamentos
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createProcedure.isPending || updateProcedure.isPending}
              >
                Salvar procedimento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
