import { useQuery } from "@tanstack/react-query";
import { sharedDemoPlansStore } from "@/shared/api/demo-plans-store";
import { queryKeys } from "@/shared/api/query-keys";
import { hasPermission, useSessionQuery } from "@/features/auth";
import { DEFAULT_STALE_DRAFT_DAYS } from "@/features/opportunities/lib/opportunities-rules";

/**
 * Lightweight read-only query over `sharedDemoPlansStore` to list clinic treatment plans
 * for opportunity derivation without creating circular feature imports.
 */
export function useClinicPlansQuery(staleDraftDays = DEFAULT_STALE_DRAFT_DAYS) {
  const { data: session } = useSessionQuery();
  const clinicId = session?.clinic.id ?? "";
  const canAccess = hasPermission(session?.user, "opportunities:access");

  return useQuery({
    queryKey: queryKeys.opportunities.list(clinicId, staleDraftDays),
    queryFn: () => sharedDemoPlansStore.listPlans(clinicId),
    placeholderData: (previousData) => previousData,
    enabled: Boolean(session && clinicId && canAccess),
  });
}
