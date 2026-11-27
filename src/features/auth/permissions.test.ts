import { describe, expect, it } from "vitest";
import { canManageAppointment, hasPermission } from "@/features/auth/permissions";

describe("RBAC permissions", () => {
  it("bloqueia acesso clínico para recepcionista", () => {
    const recepcionista = { roles: ["recepcionista"] as const, active: true };
    expect(hasPermission(recepcionista, "patients:read")).toBe(true);
    expect(hasPermission(recepcionista, "patients:write")).toBe(true);
    expect(hasPermission(recepcionista, "finance:access")).toBe(true);
    expect(hasPermission(recepcionista, "clinical:access")).toBe(false);
    expect(hasPermission(recepcionista, "settings:access")).toBe(false);
  });

  it("exige CRO ativo para papel dentista", () => {
    const dentistWithoutCro = { roles: ["dentista"] as const, active: true };
    const dentistWithCro = { roles: ["dentista"] as const, cro: "CRO-PA 4120", active: true };

    expect(hasPermission(dentistWithoutCro, "clinical:access")).toBe(false);
    expect(hasPermission(dentistWithCro, "clinical:access")).toBe(true);
    expect(hasPermission({ ...dentistWithCro, active: false }, "clinical:access")).toBe(false);
  });

  it("suporta papéis combinados no mesmo usuário", () => {
    const combo = {
      roles: ["dentista", "gestor"] as const,
      cro: "CRO-PA 4120",
      active: true,
    };
    expect(hasPermission(combo, "clinical:access")).toBe(true);
    expect(hasPermission(combo, "settings:access")).toBe(true);
    expect(hasPermission(combo, "finance:access")).toBe(true);
  });

  it("restringe dentista aos próprios agendamentos e libera recepção/gestor", () => {
    const dentist = {
      id: "dent-1",
      roles: ["dentista"] as const,
      cro: "CRO-PA 5388",
      active: true,
    };
    const recep = { id: "rec-1", roles: ["recepcionista"] as const, active: true };
    const gestor = { id: "gest-1", roles: ["gestor"] as const, active: true };

    expect(canManageAppointment(dentist, "dent-1")).toBe(true);
    expect(canManageAppointment(dentist, "dent-2")).toBe(false);
    expect(canManageAppointment(recep, "dent-2")).toBe(true);
    expect(canManageAppointment(gestor, "dent-2")).toBe(true);
  });

  it("restringe plans:write apenas a dentista ativo com CRO", () => {
    const gestorOnly = { roles: ["gestor"] as const, active: true };
    const recep = { roles: ["recepcionista"] as const, active: true };
    const dentistGestor = {
      roles: ["dentista", "gestor"] as const,
      cro: "CRO-PA 4120",
      active: true,
    };

    expect(hasPermission(gestorOnly, "plans:read")).toBe(true);
    expect(hasPermission(gestorOnly, "plans:write")).toBe(false);
    expect(hasPermission(recep, "plans:read")).toBe(true);
    expect(hasPermission(recep, "plans:write")).toBe(false);
    expect(hasPermission(dentistGestor, "plans:write")).toBe(true);
  });

  it("aplica RBAC financeiro para recepção, gestor e dentista sem papel financeiro", () => {
    const dentistOnly = {
      roles: ["dentista"] as const,
      cro: "CRO-PA 4120",
      active: true,
    };
    const recep = { roles: ["recepcionista"] as const, active: true };
    const gestor = { roles: ["gestor"] as const, active: true };
    const dentistGestor = {
      roles: ["dentista", "gestor"] as const,
      cro: "CRO-PA 4120",
      active: true,
    };

    expect(hasPermission(dentistOnly, "finance:access")).toBe(false);
    expect(hasPermission(dentistOnly, "finance:write")).toBe(false);
    expect(hasPermission(dentistOnly, "finance:cancel")).toBe(false);

    expect(hasPermission(recep, "finance:access")).toBe(true);
    expect(hasPermission(recep, "finance:write")).toBe(true);
    expect(hasPermission(recep, "finance:cancel")).toBe(false);

    expect(hasPermission(gestor, "finance:access")).toBe(true);
    expect(hasPermission(gestor, "finance:write")).toBe(true);
    expect(hasPermission(gestor, "finance:cancel")).toBe(true);

    expect(hasPermission(dentistGestor, "finance:cancel")).toBe(true);
  });
});
