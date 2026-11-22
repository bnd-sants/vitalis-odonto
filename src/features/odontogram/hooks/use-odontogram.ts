import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { hasPermission, useSessionQuery } from "@/features/auth";
import {
  odontogramRepository,
  type AddOdontogramRecordInput,
  type AddPreliminaryPlanItemInput,
  type OdontogramActor,
} from "@/features/odontogram/api/odontogram.repository";

function requireOdontogramActor(
  session: ReturnType<typeof useSessionQuery>["data"],
): OdontogramActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useOdontogramRecordsQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canClinical = hasPermission(session?.user, "clinical:access");

  return useQuery({
    queryKey: queryKeys.odontogram.records(clinicId, patientId ?? ""),
    queryFn: () =>
      odontogramRepository.listRecords(requireOdontogramActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId && canClinical),
  });
}

export function usePreliminaryPlanItemsQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canView =
    hasPermission(session?.user, "clinical:access") || hasPermission(session?.user, "plans:read");

  return useQuery({
    queryKey: queryKeys.odontogram.preliminaryPlanItems(clinicId, patientId ?? ""),
    queryFn: () =>
      odontogramRepository.listPreliminaryPlanItems(
        requireOdontogramActor(session),
        patientId ?? "",
      ),
    enabled: Boolean(session && patientId && canView),
  });
}

export function useAddOdontogramRecordMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: AddOdontogramRecordInput) =>
      odontogramRepository.addRecord(requireOdontogramActor(session), patientId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.odontogram.all });
    },
  });
}

export function useCloseOdontogramRecordMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (recordId: ID) =>
      odontogramRepository.closeRecord(requireOdontogramActor(session), patientId, recordId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.odontogram.all });
    },
  });
}

export function useAddPreliminaryPlanItemMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: AddPreliminaryPlanItemInput) =>
      odontogramRepository.addPreliminaryPlanItem(
        requireOdontogramActor(session),
        patientId,
        input,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.odontogram.all });
    },
  });
}
