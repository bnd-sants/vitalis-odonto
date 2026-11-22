import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/query-keys";
import { authRepository } from "@/features/auth/api/auth.repository";

export function useSessionQuery() {
  return useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: () => authRepository.getSession(),
    staleTime: Infinity,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      authRepository.loginWithEmail(email, password),
    onSuccess: (session) => {
      queryClient.setQueryData(queryKeys.auth.session, session);
    },
  });
}

export function useSwitchDemoUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => authRepository.loginAsDemoUser(userId),
    onSuccess: (session) => {
      queryClient.setQueryData(queryKeys.auth.session, session);
      queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authRepository.logout(),
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.auth.session, null);
    },
  });
}
