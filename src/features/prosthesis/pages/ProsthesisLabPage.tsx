import { useMemo, useState, type DragEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import type { ID, ProsthesisOrder, ProsthesisOrderStatus } from "@/shared/types/domain";
import { formatISODateTimeBR, formatLocalDateBR, getTodayLocalDate } from "@/shared/lib/date";
import { formatCentsToBRL } from "@/shared/lib/money";
import { ConfirmDialog } from "@/shared/components/ConfirmDialog";
import { EmptyState } from "@/shared/components/EmptyState";
import { useSessionQuery } from "@/features/auth";
import { usePatientsQuery } from "@/features/patients";
import { useDentistsQuery } from "@/features/schedule";
import {
  PROSTHESIS_ORDER_STATUSES,
  PROSTHESIS_STATUS_LABELS,
} from "@/features/prosthesis/schemas/prosthesis.schema";
import {
  filterProsthesisOrders,
  getAdjacentProsthesisStatuses,
  groupProsthesisOrdersByStatus,
  isProsthesisOrderOverdue,
  summarizeProsthesisOrders,
  type ProsthesisLabSuggestion,
} from "@/features/prosthesis/lib/prosthesis-rules";
import {
  useApprovedProsthesisSuggestionsQuery,
  useArchiveProsthesisOrderMutation,
  useCreateProsthesisOrderMutation,
  useProsthesisOrdersQuery,
  useTransitionProsthesisStatusMutation,
} from "@/features/prosthesis/hooks/use-prosthesis";
import { ProsthesisOrderDialog } from "@/features/prosthesis/components/ProsthesisOrderDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const COLUMN_STYLES: Record<
  ProsthesisOrderStatus,
  {
    headerClass: string;
    badgeClass: string;
    Icon: typeof ClipboardList;
    emptyText: string;
  }
> = {
  solicitacao: {
    headerClass: "border-border bg-muted/60 text-text-strong",
    badgeClass: "bg-background text-text-strong border-border",
    Icon: ClipboardList,
    emptyText: "Nenhuma solicitação aguardando envio.",
  },
  enviado_laboratorio: {
    headerClass: "border-warning/30 bg-warning-50/70 text-warning-700",
    badgeClass: "bg-surface text-warning-700 border-warning/30",
    Icon: Truck,
    emptyText: "Nenhum pedido em produção no laboratório.",
  },
  retornado_clinica: {
    headerClass: "border-primary-100 bg-primary-50/80 text-primary-800",
    badgeClass: "bg-surface text-primary-800 border-primary-100",
    Icon: PackageCheck,
    emptyText: "Nenhuma peça aguardando instalação.",
  },
  instalado: {
    headerClass: "border-success/30 bg-success-50/80 text-success-700",
    badgeClass: "bg-surface text-success-700 border-success/30",
    Icon: CheckCircle2,
    emptyText: "Nenhuma prótese instalada registrada.",
  },
};

export function ProsthesisLabPage() {
  const { data: session } = useSessionQuery();
  const [search, setSearch] = useState("");
  const [laboratoryFilter, setLaboratoryFilter] = useState("all");
  const [dentistFilter, setDentistFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [quickLabName, setQuickLabName] = useState("Laboratório parceiro");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ProsthesisOrder | null>(null);
  const [archivingOrder, setArchivingOrder] = useState<ProsthesisOrder | null>(null);
  const [draggingOrderId, setDraggingOrderId] = useState<ID | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<ProsthesisOrderStatus | null>(null);

  const {
    data: orders = [],
    isLoading,
    isError,
    error,
  } = useProsthesisOrdersQuery({ includeInactive: showArchived });
  const { data: suggestions = [] } = useApprovedProsthesisSuggestionsQuery();
  const { data: patients = [] } = usePatientsQuery({ includeInactive: true });
  const { data: dentists = [] } = useDentistsQuery();

  const createOrderMutation = useCreateProsthesisOrderMutation();
  const transitionMutation = useTransitionProsthesisStatusMutation();
  const archiveMutation = useArchiveProsthesisOrderMutation();

  const todayLocalDate = getTodayLocalDate();

  const patientNamesById = useMemo(
    () => new Map<ID, string>(patients.map((patient) => [patient.id, patient.full_name])),
    [patients],
  );
  const dentistNamesById = useMemo(
    () => new Map<ID, string>(dentists.map((dentist) => [dentist.id, dentist.full_name])),
    [dentists],
  );

  const laboratories = useMemo(() => {
    const unique = new Map<string, string>();
    for (const order of orders) {
      const normalized = order.laboratory_name.trim().toLowerCase();
      if (normalized && !unique.has(normalized)) {
        unique.set(normalized, order.laboratory_name.trim());
      }
    }
    return Array.from(unique.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [orders]);

  const summary = useMemo(
    () => summarizeProsthesisOrders(orders, todayLocalDate),
    [orders, todayLocalDate],
  );

  const filteredOrders = useMemo(
    () =>
      filterProsthesisOrders(orders, {
        search,
        laboratory: laboratoryFilter,
        dentistId: dentistFilter,
        patientNamesById,
        dentistNamesById,
      }),
    [orders, search, laboratoryFilter, dentistFilter, patientNamesById, dentistNamesById],
  );

  const columns = useMemo(() => groupProsthesisOrdersByStatus(filteredOrders), [filteredOrders]);

  const defaultDentistId = session?.user.roles.includes("dentista")
    ? session.user.id
    : (dentists[0]?.id ?? "");

  const handleOpenCreate = () => {
    setEditingOrder(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (order: ProsthesisOrder) => {
    setEditingOrder(order);
    setDialogOpen(true);
  };

  const handleMoveStatus = async (order: ProsthesisOrder, nextStatus: ProsthesisOrderStatus) => {
    if (!order.active || order.status === nextStatus) {
      return;
    }
    try {
      await transitionMutation.mutateAsync({ id: order.id, nextStatus });
      toast.success(`Pedido movido para "${PROSTHESIS_STATUS_LABELS[nextStatus]}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar etapa do pedido.");
    }
  };

  const handleConfirmArchive = async () => {
    if (!archivingOrder) {
      return;
    }
    try {
      await archiveMutation.mutateAsync(archivingOrder.id);
      toast.success("Pedido arquivado (mantido no histórico sem exclusão física).");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao arquivar pedido.");
    } finally {
      setArchivingOrder(null);
    }
  };

  const handleGenerateFromSuggestion = async (suggestion: ProsthesisLabSuggestion) => {
    const labName = quickLabName.trim() || "Laboratório parceiro";
    try {
      await createOrderMutation.mutateAsync({
        patient_id: suggestion.patientId,
        dentist_id: suggestion.dentistId,
        treatment_plan_id: suggestion.plan.id,
        treatment_item_id: suggestion.item.id,
        tooth_fdi: suggestion.item.tooth_fdi,
        procedure_name: suggestion.item.procedure_name,
        prosthesis_type: suggestion.suggestedProsthesisType,
        laboratory_name: labName,
        cost_cents: suggestion.suggestedCostCents,
        notes: suggestion.plan.title
          ? `Gerado a partir do plano aprovado: ${suggestion.plan.title}`
          : "Gerado a partir de plano de tratamento aprovado.",
      });
      toast.success(`Pedido gerado em Solicitação para "${suggestion.item.procedure_name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível gerar o pedido.");
    }
  };

  const handleCardKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    order: ProsthesisOrder,
    previous: ProsthesisOrderStatus | null,
    next: ProsthesisOrderStatus | null,
  ) => {
    if (!order.active || event.target !== event.currentTarget) {
      return;
    }
    if (event.key === "ArrowRight" && next) {
      event.preventDefault();
      void handleMoveStatus(order, next);
    } else if (event.key === "ArrowLeft" && previous) {
      event.preventDefault();
      void handleMoveStatus(order, previous);
    }
  };

  const handleDragStart = (event: DragEvent<HTMLElement>, order: ProsthesisOrder) => {
    if (!order.active) {
      return;
    }
    event.dataTransfer.setData("text/plain", order.id);
    event.dataTransfer.effectAllowed = "move";
    setDraggingOrderId(order.id);
  };

  const handleColumnDragOver = (event: DragEvent<HTMLElement>, status: ProsthesisOrderStatus) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== status) {
      setDragOverColumn(status);
    }
  };

  const handleColumnDrop = (event: DragEvent<HTMLElement>, status: ProsthesisOrderStatus) => {
    event.preventDefault();
    const orderId = event.dataTransfer.getData("text/plain") || draggingOrderId;
    setDraggingOrderId(null);
    setDragOverColumn(null);
    if (!orderId) {
      return;
    }
    const order = orders.find((item) => item.id === orderId);
    if (order && order.active && order.status !== status) {
      void handleMoveStatus(order, status);
    }
  };

  const hasActiveFilters =
    search.trim().length > 0 || laboratoryFilter !== "all" || dentistFilter !== "all";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-strong">
            Controle de Prótese e Laboratório
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhe pedidos protéticos em 4 etapas — da solicitação ao retorno e instalação na
            clínica.
          </p>
        </div>

        <Button type="button" onClick={handleOpenCreate}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Nova solicitação de prótese
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border bg-surface shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Pedidos ativos</p>
            <p className="mt-1 font-display text-2xl font-semibold text-text-strong">
              {summary.totalActive}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {summary.byStatus.solicitacao} em solicitação
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">No laboratório</p>
            <p className="mt-1 font-display text-2xl font-semibold text-warning-700">
              {summary.byStatus.enviado_laboratorio}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Aguardando retorno físico</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Prontos na clínica</p>
            <p className="mt-1 font-display text-2xl font-semibold text-primary-700">
              {summary.byStatus.retornado_clinica}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {summary.byStatus.instalado} instalados no total
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Custo lab em aberto</p>
              {summary.overdueCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive-50 px-2 py-0.5 text-[11px] font-semibold text-destructive-700">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {summary.overdueCount} atrasado{summary.overdueCount > 1 ? "s" : ""}
                </span>
              )}
            </div>
            <p className="mt-1 font-display text-2xl font-semibold text-text-strong">
              {formatCentsToBRL(summary.openCostCents)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Peças ainda não instaladas</p>
          </CardContent>
        </Card>
      </div>

      {/* Sugestões de planos aprovados */}
      {suggestions.length > 0 && (
        <section
          aria-labelledby="prosthesis-suggestions-heading"
          className="rounded-xl border border-primary-100 bg-primary-50/40 p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              <div>
                <h2
                  id="prosthesis-suggestions-heading"
                  className="font-display text-sm font-semibold text-text-strong"
                >
                  Sugestões de planos aprovados ({suggestions.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Itens aprovados com envio laboratorial ainda sem pedido protético vinculado.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Label
                htmlFor="quick-lab-name"
                className="whitespace-nowrap text-xs text-muted-foreground"
              >
                Laboratório padrão:
              </Label>
              <Input
                id="quick-lab-name"
                value={quickLabName}
                onChange={(event) => setQuickLabName(event.target.value)}
                className="h-8 w-48 bg-surface text-xs"
                placeholder="Nome do laboratório"
              />
            </div>
          </div>

          <ul className="mt-3 divide-y divide-primary-100/80 rounded-lg border border-primary-100 bg-surface">
            {suggestions.map((suggestion) => {
              const patientName =
                patientNamesById.get(suggestion.patientId) ?? "Paciente não localizado";
              const dentistName = dentistNamesById.get(suggestion.dentistId) ?? "Dentista";

              return (
                <li
                  key={suggestion.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-text-strong">
                        {suggestion.item.procedure_name}
                      </span>
                      {suggestion.item.tooth_fdi && (
                        <span className="rounded-full border border-primary-100 bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-800">
                          Dente {suggestion.item.tooth_fdi}
                        </span>
                      )}
                      {suggestion.suggestedCostCents !== undefined && (
                        <span className="text-xs text-muted-foreground">
                          Custo est.: {formatCentsToBRL(suggestion.suggestedCostCents)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Paciente:{" "}
                      <strong className="font-medium text-text-strong">{patientName}</strong> ·{" "}
                      {dentistName}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={createOrderMutation.isPending}
                    onClick={() => void handleGenerateFromSuggestion(suggestion)}
                  >
                    <FlaskConical className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Gerar pedido
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] max-w-md flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por paciente, laboratório, dentista ou peça..."
              aria-label="Buscar pedidos de prótese"
              className="pl-9"
            />
          </div>

          <Select value={laboratoryFilter} onValueChange={setLaboratoryFilter}>
            <SelectTrigger aria-label="Filtrar por laboratório" className="w-[210px] bg-background">
              <SelectValue placeholder="Todos os laboratórios" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os laboratórios</SelectItem>
              {laboratories.map((lab) => (
                <SelectItem key={lab} value={lab}>
                  {lab}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={dentistFilter} onValueChange={setDentistFilter}>
            <SelectTrigger aria-label="Filtrar por dentista" className="w-[210px] bg-background">
              <SelectValue placeholder="Todos os dentistas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os dentistas</SelectItem>
              {dentists.map((dentist) => (
                <SelectItem key={dentist.id} value={dentist.id}>
                  {dentist.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2.5">
          <Switch
            id="show-archived-prosthesis"
            checked={showArchived}
            onCheckedChange={setShowArchived}
          />
          <Label htmlFor="show-archived-prosthesis" className="cursor-pointer text-sm">
            Mostrar arquivados
          </Label>
        </div>
      </div>

      {/* Board Kanban */}
      {isLoading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          Carregando controle de prótese...
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive-50 p-4 text-sm text-destructive-700">
          {error instanceof Error ? error.message : "Erro ao carregar pedidos de prótese."}
        </div>
      ) : orders.length === 0 && !hasActiveFilters ? (
        <EmptyState
          icon={FlaskConical}
          title="Nenhum pedido protético cadastrado"
          description="Crie uma nova solicitação de prótese ou gere automaticamente a partir de um plano de tratamento aprovado."
          action={
            <Button type="button" onClick={handleOpenCreate}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Nova solicitação de prótese
            </Button>
          }
        />
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
          aria-label="Quadro Kanban de Prótese e Laboratório"
        >
          {PROSTHESIS_ORDER_STATUSES.map((status) => {
            const columnOrders = columns[status];
            const config = COLUMN_STYLES[status];
            const ColumnIcon = config.Icon;
            const isDropTarget = dragOverColumn === status;

            return (
              <section
                key={status}
                aria-labelledby={`prosthesis-col-${status}`}
                data-testid={`kanban-column-${status}`}
                onDragOver={(event) => handleColumnDragOver(event, status)}
                onDragLeave={() => {
                  if (dragOverColumn === status) {
                    setDragOverColumn(null);
                  }
                }}
                onDrop={(event) => handleColumnDrop(event, status)}
                className={cn(
                  "flex min-h-[340px] flex-col rounded-xl border border-border bg-surface/70 shadow-xs transition-colors",
                  isDropTarget && "border-primary ring-2 ring-primary/30",
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-t-xl border-b px-3.5 py-3",
                    config.headerClass,
                  )}
                >
                  <div className="flex items-center gap-2">
                    <ColumnIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <h2
                      id={`prosthesis-col-${status}`}
                      className="font-display text-sm font-semibold"
                    >
                      {PROSTHESIS_STATUS_LABELS[status]}
                    </h2>
                  </div>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-xs font-semibold",
                      config.badgeClass,
                    )}
                  >
                    {columnOrders.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-3">
                  {columnOrders.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      {hasActiveFilters
                        ? "Nenhum pedido corresponde aos filtros."
                        : config.emptyText}
                    </p>
                  ) : (
                    columnOrders.map((order) => {
                      const patientName =
                        patientNamesById.get(order.patient_id) ?? "Paciente não localizado";
                      const dentistName = dentistNamesById.get(order.dentist_id) ?? "Dentista";
                      const { previous, next } = getAdjacentProsthesisStatuses(order.status);
                      const overdue = isProsthesisOrderOverdue(order, todayLocalDate);

                      return (
                        <article
                          key={order.id}
                          tabIndex={0}
                          draggable={order.active}
                          onDragStart={(event) => handleDragStart(event, order)}
                          onDragEnd={() => {
                            setDraggingOrderId(null);
                            setDragOverColumn(null);
                          }}
                          onKeyDown={(event) => handleCardKeyDown(event, order, previous, next)}
                          aria-label={`${order.procedure_name} — ${patientName} (${PROSTHESIS_STATUS_LABELS[order.status]})`}
                          className={cn(
                            "space-y-2.5 rounded-lg border border-border bg-surface p-3 shadow-xs transition-shadow hover:shadow-sm",
                            !order.active && "opacity-70",
                            overdue && "border-destructive/40",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <Link
                                to={`/pacientes/${order.patient_id}`}
                                className="block truncate text-sm font-semibold text-text-strong hover:text-primary hover:underline"
                              >
                                {patientName}
                              </Link>
                              <p className="text-xs font-medium text-text-soft">
                                {order.procedure_name}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {order.prosthesis_type}
                              </p>
                            </div>

                            {order.active && (
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:text-text-strong"
                                  aria-label={`Editar pedido ${order.procedure_name}`}
                                  onClick={() => handleOpenEdit(order)}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  aria-label={`Arquivar pedido ${order.procedure_name}`}
                                  onClick={() => setArchivingOrder(order)}
                                >
                                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              </div>
                            )}
                          </div>

                          {/* Badges */}
                          <div className="flex flex-wrap gap-1.5">
                            {order.tooth_fdi && (
                              <span className="rounded-full border border-primary-100 bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-800">
                                Dente {order.tooth_fdi}
                              </span>
                            )}
                            {order.shade && (
                              <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-text-soft">
                                Cor {order.shade}
                              </span>
                            )}
                            {overdue && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive-50 px-2 py-0.5 text-[11px] font-semibold text-destructive-700">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                Atrasado
                              </span>
                            )}
                            {!order.active && (
                              <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                Arquivado
                              </span>
                            )}
                          </div>

                          {/* Metadados */}
                          <div className="space-y-1 text-xs text-muted-foreground">
                            <p className="flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate font-medium text-text-strong">
                                {order.laboratory_name}
                              </span>
                            </p>
                            <p className="flex items-center gap-1.5">
                              <Stethoscope className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{dentistName}</span>
                            </p>
                            {(order.due_date || order.cost_cents !== undefined) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                {order.due_date && (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1",
                                      overdue && "font-medium text-destructive-700",
                                    )}
                                  >
                                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                                    Prev.: {formatLocalDateBR(order.due_date)}
                                  </span>
                                )}
                                {order.cost_cents !== undefined && (
                                  <span className="font-medium text-text-strong">
                                    {formatCentsToBRL(order.cost_cents)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Timestamps de etapa */}
                          {(order.sent_at || order.returned_at || order.installed_at) && (
                            <div className="space-y-0.5 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                              {order.sent_at && (
                                <p>Enviado: {formatISODateTimeBR(order.sent_at)}</p>
                              )}
                              {order.returned_at && (
                                <p>Retornado: {formatISODateTimeBR(order.returned_at)}</p>
                              )}
                              {order.installed_at && (
                                <p>Instalado: {formatISODateTimeBR(order.installed_at)}</p>
                              )}
                            </div>
                          )}

                          {order.notes && (
                            <p className="line-clamp-2 rounded-md bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground">
                              {order.notes}
                            </p>
                          )}

                          {/* Ações explícitas de transição acessíveis por teclado */}
                          {order.active && (
                            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                              {previous ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  disabled={transitionMutation.isPending}
                                  aria-label={`Voltar ${order.procedure_name} para ${PROSTHESIS_STATUS_LABELS[previous]}`}
                                  onClick={() => void handleMoveStatus(order, previous)}
                                >
                                  <ArrowLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                  Voltar
                                </Button>
                              ) : (
                                <span />
                              )}

                              {next && (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs"
                                  disabled={transitionMutation.isPending}
                                  aria-label={`Avançar ${order.procedure_name} para ${PROSTHESIS_STATUS_LABELS[next]}`}
                                  onClick={() => void handleMoveStatus(order, next)}
                                >
                                  Avançar
                                  <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <ProsthesisOrderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        patients={patients}
        dentists={dentists}
        defaultDentistId={defaultDentistId}
        editingOrder={editingOrder}
      />

      <ConfirmDialog
        open={Boolean(archivingOrder)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setArchivingOrder(null);
          }
        }}
        title="Arquivar pedido de prótese?"
        description={
          archivingOrder
            ? `O pedido "${archivingOrder.procedure_name}" será ocultado do quadro ativo (arquivamento lógico, sem exclusão física).`
            : ""
        }
        confirmLabel="Arquivar pedido"
        destructive
        onConfirm={() => void handleConfirmArchive()}
      />
    </div>
  );
}
