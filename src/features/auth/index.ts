export {
  DEMO_CLINIC,
  DEMO_USERS,
  ROLE_LABELS,
  authRepository,
  type AuthRepository,
  type AuthSession,
} from "@/features/auth/api/auth.repository";
export {
  canManageAppointment,
  hasAnyRole,
  hasPermission,
  type AppPermission,
} from "@/features/auth/permissions";
export {
  useLoginMutation,
  useLogoutMutation,
  useSessionQuery,
  useSwitchDemoUserMutation,
} from "@/features/auth/hooks/use-auth";
export { RequireAuth } from "@/features/auth/components/RequireAuth";
export { RequirePermission } from "@/features/auth/components/RequirePermission";
export { LoginPage } from "@/features/auth/pages/LoginPage";
