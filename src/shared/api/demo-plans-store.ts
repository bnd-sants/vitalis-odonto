import type { ID, TreatmentItem, TreatmentPlan } from "@/shared/types/domain";
import { REPOSITORY_MODE } from "@/shared/api/client";

export const DEMO_PLANS_STORAGE_MODE = REPOSITORY_MODE;

function clonePlan(plan: TreatmentPlan): TreatmentPlan {
  return { ...plan };
}

function cloneItem(item: TreatmentItem): TreatmentItem {
  return { ...item, faces: [...item.faces] };
}

/**
 * Shared DEMO-only in-memory store for treatment plans & items (initialized empty `[]`),
 * enabling read-only visibility across Finance (BI, discount audit, commissions),
 * Prosthesis Lab, and Opportunities without circular feature dependencies.
 */
export class InMemoryDemoPlansStore {
  private plans: TreatmentPlan[];
  private items: TreatmentItem[];

  constructor(
    initialPlans: readonly TreatmentPlan[] = [],
    initialItems: readonly TreatmentItem[] = [],
  ) {
    this.plans = initialPlans.map(clonePlan);
    this.items = initialItems.map(cloneItem);
  }

  listPlans(clinicId: ID): TreatmentPlan[] {
    return this.plans
      .filter((plan) => plan.clinic_id === clinicId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(clonePlan);
  }

  listPlansByPatient(clinicId: ID, patientId: ID): TreatmentPlan[] {
    return this.plans
      .filter((plan) => plan.clinic_id === clinicId && plan.patient_id === patientId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(clonePlan);
  }

  findPlanById(clinicId: ID, planId: ID): TreatmentPlan | undefined {
    const found = this.plans.find((plan) => plan.clinic_id === clinicId && plan.id === planId);
    return found ? clonePlan(found) : undefined;
  }

  listItemsByClinic(clinicId: ID): TreatmentItem[] {
    return this.items.filter((item) => item.clinic_id === clinicId).map(cloneItem);
  }

  listItemsByPlan(clinicId: ID, planId: ID): TreatmentItem[] {
    return this.items
      .filter((item) => item.clinic_id === clinicId && item.treatment_plan_id === planId)
      .map(cloneItem);
  }

  upsertPlan(plan: TreatmentPlan): TreatmentPlan {
    const idx = this.plans.findIndex((p) => p.clinic_id === plan.clinic_id && p.id === plan.id);
    const copy = clonePlan(plan);
    if (idx === -1) {
      this.plans.push(copy);
    } else {
      this.plans[idx] = copy;
    }
    return clonePlan(copy);
  }

  replacePlanItems(clinicId: ID, planId: ID, nextItems: readonly TreatmentItem[]): TreatmentItem[] {
    this.items = this.items.filter(
      (item) => !(item.clinic_id === clinicId && item.treatment_plan_id === planId),
    );
    const cloned = nextItems.map(cloneItem);
    this.items.push(...cloned);
    return cloned.map(cloneItem);
  }

  upsertItem(item: TreatmentItem): TreatmentItem {
    const idx = this.items.findIndex((i) => i.clinic_id === item.clinic_id && i.id === item.id);
    const copy = cloneItem(item);
    if (idx === -1) {
      this.items.push(copy);
    } else {
      this.items[idx] = copy;
    }
    return cloneItem(copy);
  }
}

export function createDemoPlansStore(
  initialPlans: readonly TreatmentPlan[] = [],
  initialItems: readonly TreatmentItem[] = [],
): InMemoryDemoPlansStore {
  return new InMemoryDemoPlansStore(initialPlans, initialItems);
}

export const sharedDemoPlansStore = new InMemoryDemoPlansStore([], []);
