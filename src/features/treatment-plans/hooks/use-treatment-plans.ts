import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { sharedDemoClinicConfigStore } from "@/shared/api/demo-clinic-config-store";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import { listClinicProcedures } from "@/features/treatment-plans/lib/procedure-catalog";
import {
  treatmentPlansRepository,
  type CreateDraftPlanInput,
  type TreatmentPlanActor,
} from "@/features/treatment-plans/api/treatment-plans.repository";
import type {
  ApprovePlanInput,
  DraftPlanUpdateInput,
  UpdateItemStatusInput,
} from "@/features/treatment-plans/schemas/treatment-plan.schema";

function requirePlanActor(session: ReturnType<typeof useSessionQuery>["data"]): TreatmentPlanActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useClinicTreatmentPlansQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.treatmentPlans.byClinic(clinicId),
    queryFn: () => treatmentPlansRepository.listClinicPlans(requirePlanActor(session)),
    enabled: Boolean(session),
  });
}

export function usePatientTreatmentPlansQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.treatmentPlans.byPatient(clinicId, patientId ?? ""),
    queryFn: () =>
      treatmentPlansRepository.listPlansByPatient(requirePlanActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId),
  });
}

export function useTreatmentPlanQuery(planId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.treatmentPlans.detail(clinicId, planId ?? ""),
    queryFn: () => treatmentPlansRepository.getPlanById(requirePlanActor(session), planId ?? ""),
    enabled: Boolean(session && planId),
  });
}

export function usePendingTreatmentItemsQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.treatmentPlans.pendingItems(clinicId, patientId ?? ""),
    queryFn: () =>
      treatmentPlansRepository.listPendingItemsForPatient(
        requirePlanActor(session),
        patientId ?? "",
      ),
    enabled: Boolean(session && patientId),
  });
}

export function useClinicProcedureCatalogQuery(includeInactive = false) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.settings.catalog(clinicId, includeInactive),
    queryFn: () => listClinicProcedures(clinicId, includeInactive),
    enabled: Boolean(clinicId),
  });
}

export function useClinicFinancePolicyQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.settings.financePolicy(clinicId),
    queryFn: () => sharedDemoClinicConfigStore.getFinancePolicy(clinicId),
    enabled: Boolean(clinicId),
  });
}

export function useCreateDraftPlanMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input?: CreateDraftPlanInput) =>
      treatmentPlansRepository.createDraftPlan(requirePlanActor(session), patientId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.odontogram.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    },
  });
}

export function useUpdateDraftPlanMutation(planId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: DraftPlanUpdateInput) =>
      treatmentPlansRepository.updateDraftPlan(requirePlanActor(session), planId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.odontogram.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    },
  });
}

export function useCreateRevisionDraftMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (sourcePlanId: ID) =>
      treatmentPlansRepository.createRevisionDraft(requirePlanActor(session), sourcePlanId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    },
  });
}

export function useCreateAlternativeOptionMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ sourcePlanId, title }: { sourcePlanId: ID; title?: string }) =>
      treatmentPlansRepository.createAlternativeOption(
        requirePlanActor(session),
        sourcePlanId,
        title,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    },
  });
}

export function useApprovePlanMutation(planId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: ApprovePlanInput) =>
      treatmentPlansRepository.approvePlan(requirePlanActor(session), planId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.prosthesis.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    },
  });
}

export function useUpdateTreatmentItemStatusMutation(planId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: ID; input: UpdateItemStatusInput }) =>
      treatmentPlansRepository.updateItemStatus(requirePlanActor(session), planId, itemId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.odontogram.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.prosthesis.all });
    },
  });
}
