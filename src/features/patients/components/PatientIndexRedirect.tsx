import { Navigate } from "react-router-dom";
import { hasPermission, useSessionQuery } from "@/features/auth";

export function PatientIndexRedirect() {
  const { data: session } = useSessionQuery();
  const target = hasPermission(session?.user, "clinical:access") ? "prontuario" : "dados";
  return <Navigate to={target} replace />;
}
