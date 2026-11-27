import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import {
  settingsRepository,
  type SettingsActor,
} from "@/features/settings/api/settings.repository";
import type { ChairWriteInput, UserWriteInput } from "@/features/settings/schemas/settings.schema";

function requireSettingsActor(session: ReturnType<typeof useSessionQuery>["data"]): SettingsActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useSettingsUsersQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.settings.users(clinicId),
    queryFn: () => settingsRepository.listUsers(requireSettingsActor(session)),
    enabled: Boolean(session),
  });
}

export function useSettingsChairsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.settings.chairs(clinicId),
    queryFn: () => settingsRepository.listChairs(requireSettingsActor(session)),
    enabled: Boolean(session),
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
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
    },
  });
}
