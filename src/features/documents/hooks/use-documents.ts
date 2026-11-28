import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import {
  documentsRepository,
  type DocumentActor,
} from "@/features/documents/api/documents.repository";
import type { CreatePatientDocumentInput } from "@/features/documents/schemas/document.schema";

function requireDocumentActor(session: ReturnType<typeof useSessionQuery>["data"]): DocumentActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function usePatientDocumentsQuery(patientId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.documents.byPatient(clinicId, patientId ?? ""),
    queryFn: () =>
      documentsRepository.listByPatient(requireDocumentActor(session), patientId ?? ""),
    enabled: Boolean(session && patientId),
  });
}

export function usePatientDocumentQuery(documentId?: ID) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.documents.detail(clinicId, documentId ?? ""),
    queryFn: () => documentsRepository.getById(requireDocumentActor(session), documentId ?? ""),
    enabled: Boolean(session && documentId),
  });
}

export function useCreatePatientDocumentMutation(patientId: ID) {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: CreatePatientDocumentInput) =>
      documentsRepository.createDocument(requireDocumentActor(session), patientId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
    },
  });
}
