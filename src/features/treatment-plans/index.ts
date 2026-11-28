export {
  PROCEDURE_CATALOG,
  findProcedureByCode,
  listClinicProcedures,
  suggestProcedureForCondition,
} from "@/features/treatment-plans/lib/procedure-catalog";
export {
  addMonthsToLocalDate,
  buildInstallments,
  calculateDiscountBps,
  calculateTotals,
  canEditPlan,
  canTransitionItemStatus,
  canTransitionPlanStatus,
  derivePlanStatusAfterItemChange,
  exceedsDiscountAuditThreshold,
  formatBpsToPercent,
  groupPlansForComparison,
  selectNextSchedulableItems,
  type BudgetTotals,
  type BuildInstallmentsParams,
  type PlanComparisonEntry,
  type PlannedInstallment,
  type PricedBudgetItem,
  type SchedulableTreatmentItem,
} from "@/features/treatment-plans/lib/budget-rules";
export {
  InMemoryTreatmentPlansRepository,
  createInMemoryTreatmentPlansRepository,
  treatmentPlansRepository,
  type ApprovePlanResult,
  type CreateDraftPlanInput,
  type TreatmentPlanActor,
  type TreatmentPlanWithDetails,
  type TreatmentPlansRepository,
} from "@/features/treatment-plans/api/treatment-plans.repository";
export {
  useApprovePlanMutation,
  useClinicFinancePolicyQuery,
  useClinicProcedureCatalogQuery,
  useClinicTreatmentPlansQuery,
  useCreateAlternativeOptionMutation,
  useCreateDraftPlanMutation,
  useCreateRevisionDraftMutation,
  usePatientTreatmentPlansQuery,
  usePendingTreatmentItemsQuery,
  useTreatmentPlanQuery,
  useUpdateDraftPlanMutation,
  useUpdateTreatmentItemStatusMutation,
} from "@/features/treatment-plans/hooks/use-treatment-plans";
export { InstallmentEditor } from "@/features/treatment-plans/components/InstallmentEditor";
export { TreatmentBudgetBuilder } from "@/features/treatment-plans/components/TreatmentBudgetBuilder";
export { BudgetPrintView } from "@/features/treatment-plans/components/BudgetPrintView";
export { TreatmentPlanListPage } from "@/features/treatment-plans/pages/TreatmentPlanListPage";
export { TreatmentPlanDetailPage } from "@/features/treatment-plans/pages/TreatmentPlanDetailPage";
