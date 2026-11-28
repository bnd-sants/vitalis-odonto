import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { hasPermission, useSessionQuery } from "@/features/auth";
import {
  financeRepository,
  type CommissionFilters,
  type FinanceActor,
} from "@/features/finance/api/finance.repository";
import type {
  CancelTransactionInput,
  CreateCashClosingInput,
  CreateManualTransactionInput,
  PayoutCommissionInput,
  SettleTransactionInput,
} from "@/features/finance/schemas/finance.schema";

function requireFinanceActor(session: ReturnType<typeof useSessionQuery>["data"]): FinanceActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useFinanceTransactionsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "finance:access");

  return useQuery({
    queryKey: queryKeys.finance.transactions(clinicId),
    queryFn: () => financeRepository.listTransactions(requireFinanceActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useFinanceClinicPlansQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "finance:access");

  return useQuery({
    queryKey: [...queryKeys.finance.all, clinicId, "clinic-plans"] as const,
    queryFn: () => financeRepository.listClinicPlans(requireFinanceActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useFinancePolicyQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess =
    hasPermission(session?.user, "finance:access") ||
    hasPermission(session?.user, "finance:commissions_own");

  return useQuery({
    queryKey: queryKeys.settings.financePolicy(clinicId),
    queryFn: () => financeRepository.getFinancePolicy(requireFinanceActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useCashClosingsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "finance:access");

  return useQuery({
    queryKey: queryKeys.finance.closings(clinicId),
    queryFn: () => financeRepository.listCashClosings(requireFinanceActor(session)),
    enabled: Boolean(session) && canAccess,
  });
}

export function useFinanceCommissionsQuery(filters: CommissionFilters = {}) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canViewCommissions = hasPermission(session?.user, "finance:commissions_own");

  return useQuery({
    queryKey: queryKeys.finance.commissions(clinicId, filters),
    queryFn: () => financeRepository.getCommissionSummary(requireFinanceActor(session), filters),
    enabled: Boolean(session) && canViewCommissions,
  });
}

export function useCreateManualTransactionMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: CreateManualTransactionInput) =>
      financeRepository.createManualTransaction(requireFinanceActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
    },
  });
}

export function useSettleTransactionMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ transactionId, input }: { transactionId: ID; input: SettleTransactionInput }) =>
      financeRepository.settleTransaction(requireFinanceActor(session), transactionId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
    },
  });
}

export function useCancelTransactionMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ transactionId, input }: { transactionId: ID; input: CancelTransactionInput }) =>
      financeRepository.cancelTransaction(requireFinanceActor(session), transactionId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.treatmentPlans.all });
    },
  });
}

export function useCreateCashClosingMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: CreateCashClosingInput) =>
      financeRepository.createCashClosing(requireFinanceActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function usePayoutCommissionMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: PayoutCommissionInput) =>
      financeRepository.payoutCommission(requireFinanceActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}
