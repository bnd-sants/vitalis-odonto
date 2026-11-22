export {
  DEMO_CHAIRS,
  InMemoryScheduleRepository,
  createFictitiousDemoAppointments,
  createInMemoryScheduleRepository,
  scheduleRepository,
  type InMemoryScheduleRepositoryOptions,
  type ScheduleActor,
  type ScheduleListParams,
  type ScheduleRepository,
} from "@/features/schedule/api/schedule.repository";
export {
  ALLOWED_STATUS_TRANSITIONS,
  OCCUPYING_STATUSES,
  canRecordArrival,
  canRescheduleAppointment,
  canTransitionAppointmentStatus,
  findScheduleConflict,
  intervalsOverlap,
  isOccupyingStatus,
  migrateLegacyAppointmentStatus,
  type LegacyAppointmentStatus,
  type ScheduleConflictCandidate,
  type ScheduleConflictResult,
} from "@/features/schedule/lib/schedule-rules";
export {
  buildWhatsAppConfirmationMessage,
  buildWhatsAppConfirmationUrl,
  resolveWhatsAppRecipient,
  type WhatsAppConfirmationParams,
  type WhatsAppRecipient,
} from "@/features/schedule/lib/whatsapp";
export {
  useAppointmentsQuery,
  useChairsQuery,
  useCreateAppointmentMutation,
  useDentistsQuery,
  useMarkWhatsAppClickedMutation,
  useRecordArrivalMutation,
  useRescheduleAppointmentMutation,
  useTransitionAppointmentStatusMutation,
} from "@/features/schedule/hooks/use-schedule";
export { SchedulePage } from "@/features/schedule/pages/SchedulePage";
