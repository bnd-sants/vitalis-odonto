import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { hasPermission, useSessionQuery } from "@/features/auth";
import {
  anamnesisRepository,
  type AnamnesisActor,
} from "@/features/clinical/anamnesis/api/anamnesis.repository";
import type { AnamnesisCreateInput } from "@/features/clinical/anamnesis/schemas/anamnesis.schema";

function requireAnamnesisActor(
  session: ReturnType<typeof useSessionQuery>["data"],
): AnamnesisActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useCurrentAnamnesisQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canClinical = hasPermission(session?.user, "clinical:access");

  return useQuery({
    queryKey: queryKeys.clinical.anamnesisCurrent(clinicId, patientId ?? ""),
    queryFn: () => anamnesisRepository.getCurrent(requireAnamnesisActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId && canClinical),
  });
}

export function usePatientAlertSummaryQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canReadAlerts = hasPermission(session?.user, "clinical:alerts_read");

  return useQuery({
    queryKey: queryKeys.clinical.anamnesisAlertSummary(clinicId, patientId ?? ""),
    queryFn: () =>
      anamnesisRepository.getAlertSummary(requireAnamnesisActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId && canReadAlerts),
  });
}

export function useAnamnesisVersionsQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canClinical = hasPermission(session?.user, "clinical:access");

  return useQuery({
    queryKey: queryKeys.clinical.anamnesisVersions(clinicId, patientId ?? ""),
    queryFn: () =>
      anamnesisRepository.listVersions(requireAnamnesisActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId && canClinical),
  });
}

export function useCreateAnamnesisVersionMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: AnamnesisCreateInput) =>
      anamnesisRepository.createVersion(requireAnamnesisActor(session), patientId, input),
    onSuccess: (created) => {
      if (session) {
        queryClient.setQueryData(
          queryKeys.clinical.anamnesisCurrent(session.clinic.id, patientId),
          created,
        );
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.clinical.all });
    },
  });
}
