import type { ID, User, UserRole } from "@/shared/types/domain";

export type AppPermission =
  | "schedule:view"
  | "schedule:manage_all"
  | "schedule:manage_own"
  | "patients:read"
  | "patients:write"
  | "clinical:access"
  | "clinical:alerts_read"
  | "documents:read"
  | "plans:read"
  | "plans:write"
  | "finance:access"
  | "finance:write"
  | "finance:cancel"
  | "finance:commissions_own"
  | "prosthesis:access"
  | "opportunities:access"
  | "settings:access";

const PERMISSION_ROLES: Record<AppPermission, readonly UserRole[]> = {
  "schedule:view": ["dentista", "recepcionista", "gestor"],
  "schedule:manage_all": ["recepcionista", "gestor"],
  "schedule:manage_own": ["dentista"],
  "patients:read": ["dentista", "recepcionista", "gestor"],
  "patients:write": ["dentista", "recepcionista", "gestor"],
  "clinical:access": ["dentista"],
  "clinical:alerts_read": ["dentista", "recepcionista", "gestor"],
  "documents:read": ["dentista", "recepcionista", "gestor"],
  "plans:read": ["dentista", "recepcionista", "gestor"],
  "plans:write": ["dentista"],
  "finance:access": ["recepcionista", "gestor"],
  "finance:write": ["recepcionista", "gestor"],
  "finance:cancel": ["gestor"],
  "finance:commissions_own": ["dentista", "gestor"],
  "prosthesis:access": ["dentista", "recepcionista", "gestor"],
  "opportunities:access": ["dentista", "recepcionista", "gestor"],
  "settings:access": ["gestor"],
};

type RoleSubject =
  (Pick<User, "active" | "cro"> & { id?: ID; roles: readonly UserRole[] }) | null | undefined;

/** Check whether user has at least one of the allowed roles (and valid CRO when dentista). */
export function hasAnyRole(user: RoleSubject, allowed: readonly UserRole[]): boolean {
  if (!user || !user.active) {
    return false;
  }
  return user.roles.some((role) => {
    if (!allowed.includes(role)) {
      return false;
    }
    if (role === "dentista" && !user.cro?.trim()) {
      return false;
    }
    return true;
  });
}

/** Check whether user holds a named application permission. */
export function hasPermission(user: RoleSubject, permission: AppPermission): boolean {
  return hasAnyRole(user, PERMISSION_ROLES[permission]);
}

/** Check whether user can create/reschedule/transition an appointment for `dentistId`. */
export function canManageAppointment(user: RoleSubject, dentistId: ID): boolean {
  if (!user || !user.active) {
    return false;
  }
  if (hasPermission(user, "schedule:manage_all")) {
    return true;
  }
  return hasPermission(user, "schedule:manage_own") && Boolean(user.id) && user.id === dentistId;
}
