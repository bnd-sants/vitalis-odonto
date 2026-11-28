import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppointmentStatus, ID } from "@/shared/types/domain";
import { UnauthorizedError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/query-keys";
import { useSessionQuery } from "@/features/auth";
import {
  scheduleRepository,
  type ScheduleActor,
  type ScheduleBlockListParams,
  type ScheduleListParams,
} from "@/features/schedule/api/schedule.repository";
import type {
  AppointmentCreateInput,
  AppointmentRescheduleInput,
} from "@/features/schedule/schemas/appointment.schema";
import type { ScheduleBlockCreateInput } from "@/features/schedule/schemas/schedule-block.schema";

function requireScheduleActor(session: ReturnType<typeof useSessionQuery>["data"]): ScheduleActor {
  if (!session) {
    throw new UnauthorizedError();
  }
  return { user: session.user };
}

export function useChairsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.schedule.chairs(clinicId),
    queryFn: () => scheduleRepository.listChairs(requireScheduleActor(session)),
    enabled: Boolean(session),
  });
}

export function useDentistsQuery() {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.schedule.dentists(clinicId),
    queryFn: () => scheduleRepository.listDentists(requireScheduleActor(session)),
    enabled: Boolean(session),
  });
}

export function useAppointmentsQuery(params?: ScheduleListParams) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.schedule.appointments(clinicId, params),
    queryFn: () => scheduleRepository.listAppointments(requireScheduleActor(session), params),
    enabled: Boolean(session),
  });
}

export function useScheduleBlocksQuery(params?: ScheduleBlockListParams) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";

  return useQuery({
    queryKey: queryKeys.schedule.blocks(clinicId, {
      fromDate: params?.fromDate,
      toDate: params?.toDate,
    }),
    queryFn: () => scheduleRepository.listBlocks(requireScheduleActor(session), params),
    enabled: Boolean(session),
  });
}

export function useCreateAppointmentMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: AppointmentCreateInput) =>
      scheduleRepository.createAppointment(requireScheduleActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useRescheduleAppointmentMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ id, input }: { id: ID; input: AppointmentRescheduleInput }) =>
      scheduleRepository.rescheduleAppointment(requireScheduleActor(session), id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useTransitionAppointmentStatusMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: ({ id, nextStatus }: { id: ID; nextStatus: AppointmentStatus }) =>
      scheduleRepository.transitionStatus(requireScheduleActor(session), id, nextStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useRecordArrivalMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (id: ID) => scheduleRepository.recordArrival(requireScheduleActor(session), id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useMarkWhatsAppClickedMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (id: ID) =>
      scheduleRepository.markWhatsAppClicked(requireScheduleActor(session), id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useCreateScheduleBlockMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (input: ScheduleBlockCreateInput) =>
      scheduleRepository.createBlock(requireScheduleActor(session), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}

export function useDeactivateScheduleBlockMutation() {
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();

  return useMutation({
    mutationFn: (id: ID) => scheduleRepository.deactivateBlock(requireScheduleActor(session), id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedule.all });
    },
  });
}
