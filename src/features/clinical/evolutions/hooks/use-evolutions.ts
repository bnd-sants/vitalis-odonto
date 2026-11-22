import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { hasPermission, useSessionQuery } from "@/features/auth";
import {
  evolutionsRepository,
  type EvolutionActor,
} from "@/features/clinical/evolutions/api/evolutions.repository";
import type { EvolutionCreateInput } from "@/features/clinical/evolutions/schemas/evolution.schema";

function requireEvolutionActor(
  session: ReturnType<typeof useSessionQuery>["data"],
): EvolutionActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useEvolutionsQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canClinical = hasPermission(session?.user, "clinical:access");

  return useQuery({
    queryKey: queryKeys.clinical.evolutions(clinicId, patientId ?? ""),
    queryFn: () =>
      evolutionsRepository.listByPatient(requireEvolutionActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId && canClinical),
  });
}

export function useCreateEvolutionMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: EvolutionCreateInput) =>
      evolutionsRepository.createEvolution(requireEvolutionActor(session), patientId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.clinical.all });
    },
  });
}

export function useCreateAddendumMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ supersedesId, input }: { supersedesId: ID; input: EvolutionCreateInput }) =>
      evolutionsRepository.createAddendum(
        requireEvolutionActor(session),
        patientId,
        supersedesId,
        input,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.clinical.all });
    },
  });
}
