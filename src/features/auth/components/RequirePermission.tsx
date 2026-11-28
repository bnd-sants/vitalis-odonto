import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useSessionQuery } from "@/features/auth/hooks/use-auth";
import { hasAnyRole, hasPermission, type AppPermission } from "@/features/auth/permissions";
import type { UserRole } from "@/shared/types/domain";
import { Button } from "@/components/ui/button";

interface RequirePermissionProps {
  permission?: AppPermission;
  anyPermission?: readonly AppPermission[];
  roles?: readonly UserRole[];
  children: ReactNode;
}

export function RequirePermission({
  permission,
  anyPermission,
  roles,
  children,
}: RequirePermissionProps) {
  const { data: session } = useSessionQuery();
  const user = session?.user;

  const allowed =
    (permission ? hasPermission(user, permission) : true) &&
    (anyPermission ? anyPermission.some((perm) => hasPermission(user, perm)) : true) &&
    (roles ? hasAnyRole(user, roles) : true);

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-surface p-8 text-center shadow-xs">
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-warning-50 text-warning-700">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="font-display text-lg font-semibold text-text-strong">Acesso restrito</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          O perfil atual não possui permissão para acessar esta área. Em produção, essa restrição
          também é aplicada pela API.
        </p>
        <div className="mt-5">
          <Button asChild variant="outline">
            <Link to="/pacientes">Ir para Pacientes</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
