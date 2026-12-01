import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import { imagingRepository, type ImagingActor } from "@/features/imaging/api/imaging.repository";
import type {
  ArchivePatientImageInput,
  CreatePatientImageInput,
} from "@/features/imaging/schemas/imaging.schema";

function requireImagingActor(session: ReturnType<typeof useSessionQuery>["data"]): ImagingActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function usePatientImagesQuery(patientId?: ID, includeArchived = false) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.imaging.byPatient(clinicId, patientId ?? "", includeArchived),
    queryFn: () =>
      imagingRepository.listByPatient(requireImagingActor(session), patientId ?? "", {
        includeArchived,
      }),
    enabled: Boolean(session && patientId),
  });
}

export function useCreatePatientImageMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: CreatePatientImageInput) =>
      imagingRepository.create(requireImagingActor(session), patientId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.imaging.all });
    },
  });
}

export function useArchivePatientImageMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ imageId, input }: { imageId: ID; input: ArchivePatientImageInput }) =>
      imagingRepository.archive(requireImagingActor(session), patientId, imageId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.imaging.all });
    },
  });
}
