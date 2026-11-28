import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID, ProsthesisOrderStatus } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { sharedDemoPlansStore } from "@/shared/api/demo-plans-store";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import {
  prosthesisRepository,
  type ProsthesisActor,
  type ProsthesisListParams,
} from "@/features/prosthesis/api/prosthesis.repository";
import {
  selectApprovedProsthesisSuggestions,
  type ProsthesisLabSuggestion,
} from "@/features/prosthesis/lib/prosthesis-rules";
import type { ProsthesisOrderInput } from "@/features/prosthesis/schemas/prosthesis.schema";

function requireProsthesisActor(
  session: ReturnType<typeof useSessionQuery>["data"],
): ProsthesisActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useProsthesisOrdersQuery(params?: ProsthesisListParams) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: [...queryKeys.prosthesis.orders(clinicId), params ?? {}] as const,
    queryFn: () => prosthesisRepository.listOrders(requireProsthesisActor(session), params),
    enabled: Boolean(session),
  });
}

/**
 * Query approved plan items with `triggers_prosthesis_lab === true` from `sharedDemoPlansStore`
 * that do not yet have an active prosthetic order linked to them.
 */
export function useApprovedProsthesisSuggestionsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  const activeOrdersQuery = useProsthesisOrdersQuery({ includeInactive: false });

  const plansSnapshotQuery = useQuery({
    queryKey: [...queryKeys.prosthesis.orders(clinicId), "plan-suggestions-source"] as const,
    queryFn: () => ({
      plans: sharedDemoPlansStore.listPlans(clinicId),
      items: sharedDemoPlansStore.listItemsByClinic(clinicId),
    }),
    enabled: Boolean(session && clinicId),
  });

  const suggestions = useMemo<ProsthesisLabSuggestion[]>(() => {
    if (!plansSnapshotQuery.data) {
      return [];
    }
    return selectApprovedProsthesisSuggestions(
      plansSnapshotQuery.data.plans,
      plansSnapshotQuery.data.items,
      activeOrdersQuery.data ?? [],
    );
  }, [plansSnapshotQuery.data, activeOrdersQuery.data]);

  return {
    data: suggestions,
    isLoading: plansSnapshotQuery.isLoading || activeOrdersQuery.isLoading,
    isError: plansSnapshotQuery.isError || activeOrdersQuery.isError,
    error: plansSnapshotQuery.error ?? activeOrdersQuery.error,
  };
}

export function useCreateProsthesisOrderMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: ProsthesisOrderInput) =>
      prosthesisRepository.createOrder(requireProsthesisActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.prosthesis.all });
    },
  });
}

export function useUpdateProsthesisOrderMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ id, input }: { id: ID; input: ProsthesisOrderInput }) =>
      prosthesisRepository.updateOrder(requireProsthesisActor(session), id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.prosthesis.all });
    },
  });
}

export function useTransitionProsthesisStatusMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ id, nextStatus }: { id: ID; nextStatus: ProsthesisOrderStatus }) =>
      prosthesisRepository.transitionStatus(requireProsthesisActor(session), id, nextStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.prosthesis.all });
    },
  });
}

export function useArchiveProsthesisOrderMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (id: ID) => prosthesisRepository.archiveOrder(requireProsthesisActor(session), id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.prosthesis.all });
    },
  });
}
