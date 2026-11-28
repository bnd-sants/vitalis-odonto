import type {
  Cents,
  ID,
  LocalDate,
  ProsthesisOrder,
  ProsthesisOrderStatus,
  TreatmentItem,
  TreatmentPlan,
  TreatmentPlanStatus,
} from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import { PROSTHESIS_ORDER_STATUSES } from "@/features/prosthesis/schemas/prosthesis.schema";

const APPROVED_LAB_PLAN_STATUSES: ReadonlySet<TreatmentPlanStatus> = new Set([
  "aprovado",
  "em_execucao",
]);

export interface ProsthesisLabSuggestion {
  key: string;
  plan: TreatmentPlan;
  item: TreatmentItem;
  patientId: ID;
  dentistId: ID;
  suggestedProsthesisType: string;
  suggestedCostCents?: Cents;
}

export interface ProsthesisAdjacentStatuses {
  previous: ProsthesisOrderStatus | null;
  next: ProsthesisOrderStatus | null;
}

export interface ProsthesisBoardFilter {
  search?: string;
  laboratory?: string;
  dentistId?: ID;
  patientNamesById?: ReadonlyMap<ID, string>;
  dentistNamesById?: ReadonlyMap<ID, string>;
}

export interface ProsthesisBoardSummary {
  totalActive: number;
  byStatus: Record<ProsthesisOrderStatus, number>;
  overdueCount: number;
  openCostCents: Cents;
}

/** Return the previous and next stages in the 4-column prosthesis Kanban workflow. */
export function getAdjacentProsthesisStatuses(
  status: ProsthesisOrderStatus,
): ProsthesisAdjacentStatuses {
  const index = PROSTHESIS_ORDER_STATUSES.indexOf(status);
  return {
    previous: index > 0 ? PROSTHESIS_ORDER_STATUSES[index - 1] : null,
    next:
      index >= 0 && index < PROSTHESIS_ORDER_STATUSES.length - 1
        ? PROSTHESIS_ORDER_STATUSES[index + 1]
        : null,
  };
}

/** Infer a concise default prosthesis type from an approved treatment procedure name. */
export function inferProsthesisTypeFromProcedure(procedureName: string): string {
  const lower = procedureName.toLowerCase();
  if (lower.includes("coroa")) {
    return "Coroa protética";
  }
  if (lower.includes("implante")) {
    return "Prótese sobre Implante";
  }
  if (lower.includes("faceta") || lower.includes("lente")) {
    return "Faceta / Lente de Contato";
  }
  if (lower.includes("placa")) {
    return "Placa Miorrelaxante";
  }
  if (lower.includes("total")) {
    return "Prótese Total";
  }
  if (lower.includes("parcial") || lower.includes("ppr")) {
    return "Prótese Parcial Removível (PPR)";
  }
  return "Prótese laboratorial";
}

/**
 * Select items from approved/in-execution plans with `triggers_prosthesis_lab === true`
 * that do not yet have an active prosthetic order linked via `treatment_item_id`.
 */
export function selectApprovedProsthesisSuggestions(
  plans: readonly TreatmentPlan[],
  items: readonly TreatmentItem[],
  orders: readonly ProsthesisOrder[],
): ProsthesisLabSuggestion[] {
  const plansById = new Map<ID, TreatmentPlan>();
  for (const plan of plans) {
    if (APPROVED_LAB_PLAN_STATUSES.has(plan.status)) {
      plansById.set(plan.id, plan);
    }
  }

  const linkedActiveItemKeys = new Set<string>();
  for (const order of orders) {
    if (order.active && order.treatment_item_id) {
      linkedActiveItemKeys.add(`${order.clinic_id}:${order.treatment_item_id}`);
    }
  }

  const suggestions: ProsthesisLabSuggestion[] = [];
  for (const item of items) {
    if (!item.triggers_prosthesis_lab) {
      continue;
    }
    if (item.status === "cancelado" || item.status === "concluido") {
      continue;
    }

    const plan = plansById.get(item.treatment_plan_id);
    if (!plan || plan.clinic_id !== item.clinic_id) {
      continue;
    }

    const key = `${item.clinic_id}:${item.id}`;
    if (linkedActiveItemKeys.has(key)) {
      continue;
    }

    suggestions.push({
      key,
      plan,
      item,
      patientId: plan.patient_id,
      dentistId: plan.dentist_id,
      suggestedProsthesisType: inferProsthesisTypeFromProcedure(item.procedure_name),
      suggestedCostCents: item.unit_cost_cents,
    });
  }

  return suggestions.sort((a, b) => {
    const aRef = a.plan.approved_at ?? a.plan.created_at;
    const bRef = b.plan.approved_at ?? b.plan.created_at;
    return bRef.localeCompare(aRef);
  });
}

/** Filter orders by search query (patient, lab, dentist, procedure, prosthesis type, tooth, shade). */
export function filterProsthesisOrders(
  orders: readonly ProsthesisOrder[],
  filter: ProsthesisBoardFilter,
): ProsthesisOrder[] {
  const search = filter.search?.trim().toLowerCase() ?? "";
  const laboratory = filter.laboratory?.trim().toLowerCase() ?? "";
  const dentistId = filter.dentistId?.trim() ?? "";

  return orders.filter((order) => {
    if (laboratory && laboratory !== "all" && order.laboratory_name.toLowerCase() !== laboratory) {
      return false;
    }
    if (dentistId && dentistId !== "all" && order.dentist_id !== dentistId) {
      return false;
    }
    if (!search) {
      return true;
    }

    const patientName = filter.patientNamesById?.get(order.patient_id)?.toLowerCase() ?? "";
    const dentistName = filter.dentistNamesById?.get(order.dentist_id)?.toLowerCase() ?? "";
    const haystacks = [
      patientName,
      dentistName,
      order.laboratory_name.toLowerCase(),
      order.procedure_name.toLowerCase(),
      order.prosthesis_type.toLowerCase(),
      order.tooth_fdi?.toLowerCase() ?? "",
      order.shade?.toLowerCase() ?? "",
    ];

    return haystacks.some((value) => value.includes(search));
  });
}

/** Group orders into the 4 Kanban columns preserving stable ordering by due date then recency. */
export function groupProsthesisOrdersByStatus(
  orders: readonly ProsthesisOrder[],
): Record<ProsthesisOrderStatus, ProsthesisOrder[]> {
  const grouped: Record<ProsthesisOrderStatus, ProsthesisOrder[]> = {
    solicitacao: [],
    enviado_laboratorio: [],
    retornado_clinica: [],
    instalado: [],
  };

  for (const order of orders) {
    grouped[order.status].push(order);
  }

  for (const status of PROSTHESIS_ORDER_STATUSES) {
    grouped[status].sort((a, b) => {
      if (status !== "instalado") {
        if (a.due_date && b.due_date && a.due_date !== b.due_date) {
          return a.due_date.localeCompare(b.due_date);
        }
        if (a.due_date && !b.due_date) {
          return -1;
        }
        if (!a.due_date && b.due_date) {
          return 1;
        }
      }
      return b.updated_at.localeCompare(a.updated_at);
    });
  }

  return grouped;
}

/** Check whether an active order has passed its due date and is not yet installed. */
export function isProsthesisOrderOverdue(
  order: Pick<ProsthesisOrder, "active" | "due_date" | "status">,
  todayLocalDate: LocalDate,
): boolean {
  return Boolean(
    order.active &&
    order.status !== "instalado" &&
    order.due_date &&
    order.due_date < todayLocalDate,
  );
}

/** Compute board summary KPIs from active prosthetic orders. */
export function summarizeProsthesisOrders(
  orders: readonly ProsthesisOrder[],
  todayLocalDate: LocalDate,
): ProsthesisBoardSummary {
  const byStatus: Record<ProsthesisOrderStatus, number> = {
    solicitacao: 0,
    enviado_laboratorio: 0,
    retornado_clinica: 0,
    instalado: 0,
  };

  let totalActive = 0;
  let overdueCount = 0;
  let openCostTotal = 0;

  for (const order of orders) {
    if (!order.active) {
      continue;
    }
    totalActive += 1;
    byStatus[order.status] += 1;
    if (isProsthesisOrderOverdue(order, todayLocalDate)) {
      overdueCount += 1;
    }
    if (order.status !== "instalado" && order.cost_cents !== undefined) {
      openCostTotal += order.cost_cents;
    }
  }

  return {
    totalActive,
    byStatus,
    overdueCount,
    openCostCents: toCents(openCostTotal),
  };
}
