import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSessionQuery } from "@/features/auth/hooks/use-auth";

export function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { data: session, isLoading } = useSessionQuery();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Carregando sessão...
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <>{children}</>;
}
