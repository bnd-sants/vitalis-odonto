import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import { financeRepository, type FinanceActor } from "@/features/finance/api/finance.repository";
import type {
  CancelTransactionInput,
  CreateManualTransactionInput,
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

  return useQuery({
    queryKey: queryKeys.finance.transactions(clinicId),
    queryFn: () => financeRepository.listTransactions(requireFinanceActor(session)),
    enabled: Boolean(session),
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
