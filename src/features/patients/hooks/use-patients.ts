import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import {
  patientsRepository,
  type PatientsListParams,
  type RepositoryActor,
} from "@/features/patients/api/patients.repository";
import type { PatientInput } from "@/features/patients/schemas/patient.schema";

function requireActor(session: ReturnType<typeof useSessionQuery>["data"]): RepositoryActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return {
    userId: session.user.id,
    clinicId: session.clinic.id,
    roles: session.user.roles,
    cro: session.user.cro,
    active: session.user.active,
  };
}

export interface UsePatientsQueryOptions {
  enabled?: boolean;
}

export function usePatientsQuery(params?: PatientsListParams, options?: UsePatientsQueryOptions) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const isEnabled = options?.enabled ?? true;

  return useQuery({
    queryKey: queryKeys.patients.list(clinicId, params),
    queryFn: () => patientsRepository.list(requireActor(session), params),
    enabled: Boolean(session) && isEnabled,
  });
}

export function usePatientQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.patients.detail(clinicId, patientId ?? ""),
    queryFn: () => patientsRepository.getById(requireActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId),
  });
}

export function useCreatePatientMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: PatientInput) => patientsRepository.create(requireActor(session), input),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
      if (session) {
        queryClient.setQueryData(queryKeys.patients.detail(session.clinic.id, created.id), created);
      }
    },
  });
}

export function useUpdatePatientMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: PatientInput) =>
      patientsRepository.update(requireActor(session), patientId, input),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
      if (session) {
        queryClient.setQueryData(queryKeys.patients.detail(session.clinic.id, updated.id), updated);
      }
    },
  });
}
