import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { hasPermission, useSessionQuery } from "@/features/auth";
import {
  settingsRepository,
  type SettingsActor,
} from "@/features/settings/api/settings.repository";
import type {
  CatalogProcedureInput,
  ChairWriteInput,
  FinancePolicyInput,
  UserWriteInput,
} from "@/features/settings/schemas/settings.schema";

function requireSettingsActor(session: ReturnType<typeof useSessionQuery>["data"]): SettingsActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useSettingsUsersQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "settings:access");

  return useQuery({
    queryKey: queryKeys.settings.users(clinicId),
    queryFn: () => settingsRepository.listUsers(requireSettingsActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useSettingsChairsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "settings:access");

  return useQuery({
    queryKey: queryKeys.settings.chairs(clinicId),
    queryFn: () => settingsRepository.listChairs(requireSettingsActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useSettingsCatalogQuery(includeInactive = true) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "settings:access");

  return useQuery({
    queryKey: queryKeys.settings.catalog(clinicId, includeInactive),
    queryFn: () =>
      settingsRepository.listCatalogProcedures(requireSettingsActor(session), {
        includeInactive,
      }),
    enabled: Boolean(session) && canAccess,
  });
}

export function useClinicFinancePolicyQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "settings:access");

  return useQuery({
    queryKey: queryKeys.settings.financePolicy(clinicId),
    queryFn: () => settingsRepository.getFinancePolicy(requireSettingsActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useCreateChairMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: ChairWriteInput) =>
      settingsRepository.createChair(requireSettingsActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useUpdateChairMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ chairId, input }: { chairId: ID; input: ChairWriteInput }) =>
      settingsRepository.updateChair(requireSettingsActor(session), chairId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useCreateSettingsUserMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: UserWriteInput) =>
      settingsRepository.createUser(requireSettingsActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
    },
  });
}

export function useUpdateSettingsUserMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ userId, input }: { userId: ID; input: UserWriteInput }) =>
      settingsRepository.updateUser(requireSettingsActor(session), userId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
    },
  });
}

export function useCreateCatalogProcedureMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: CatalogProcedureInput) =>
      settingsRepository.createCatalogProcedure(requireSettingsActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
    },
  });
}

export function useUpdateCatalogProcedureMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ procedureId, input }: { procedureId: ID; input: CatalogProcedureInput }) =>
      settingsRepository.updateCatalogProcedure(requireSettingsActor(session), procedureId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
    },
  });
}

export function useUpdateClinicFinancePolicyMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: FinancePolicyInput) =>
      settingsRepository.updateFinancePolicy(requireSettingsActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}
