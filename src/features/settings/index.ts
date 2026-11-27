export {
  SETTINGS_REPOSITORY_MODE,
  InMemorySettingsRepository,
  createInMemorySettingsRepository,
  settingsRepository,
  type InMemorySettingsRepositoryOptions,
  type SettingsActor,
  type SettingsRepository,
} from "@/features/settings/api/settings.repository";
export {
  useCreateChairMutation,
  useCreateSettingsUserMutation,
  useSettingsChairsQuery,
  useSettingsUsersQuery,
  useUpdateChairMutation,
  useUpdateSettingsUserMutation,
} from "@/features/settings/hooks/use-settings";
export { SettingsPage } from "@/features/settings/pages/SettingsPage";
