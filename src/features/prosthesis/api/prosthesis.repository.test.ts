import { describe, expect, it } from "vitest";
import type { Patient, ToothFDI, TreatmentItem, TreatmentPlan, User } from "@/shared/types/domain";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/api/client";
import { toCents } from "@/shared/lib/money";
import {
  InMemoryProsthesisRepository,
  type ProsthesisActor,
} from "@/features/prosthesis/api/prosthesis.repository";
import { selectApprovedProsthesisSuggestions } from "@/features/prosthesis/lib/prosthesis-rules";

const CLINIC_A = "clinic-a";
const CLINIC_B = "clinic-b";

const DENTIST_A: User = {
  id: "user-dent-a",
  clinic_id: CLINIC_A,
  auth_id: "auth-dent-a",
  full_name: "Dra. Camila Rocha",
  email: "camila@clinica-a.test",
  roles: ["dentista", "gestor"],
  cro: "CRO-PA 4120",
  active: true,
  created_at: "2026-01-10T10:00:00.000Z",
  updated_at: "2026-01-10T10:00:00.000Z",
};

const RECEPTIONIST_A: User = {
  id: "user-rec-a",
  clinic_id: CLINIC_A,
  auth_id: "auth-rec-a",
  full_name: "Ana Paula Costa",
  email: "ana@clinica-a.test",
  roles: ["recepcionista"],
  active: true,
  created_at: "2026-01-10T10:00:00.000Z",
  updated_at: "2026-01-10T10:00:00.000Z",
};

const DENTIST_B: User = {
  id: "user-dent-b",
  clinic_id: CLINIC_B,
  auth_id: "auth-dent-b",
  full_name: "Dr. Rafael Lima",
  email: "rafael@clinica-b.test",
  roles: ["dentista"],
  cro: "CRO-SP 9981",
  active: true,
  created_at: "2026-01-10T10:00:00.000Z",
  updated_at: "2026-01-10T10:00:00.000Z",
};

const INACTIVE_USER_A: User = {
  ...RECEPTIONIST_A,
  id: "user-inactive-a",
  active: false,
};

const DENTIST_NO_CRO_A: User = {
  ...DENTIST_A,
  id: "user-dent-no-cro",
  roles: ["dentista"],
  cro: undefined,
};

const PATIENTS: Patient[] = [
  {
    id: "pat-a-1",
    clinic_id: CLINIC_A,
    created_by: RECEPTIONIST_A.id,
    full_name: "Mariana Figueiredo",
    birth_date: "1990-05-12",
    phone_e164: "+5591988881111",
    active: true,
    created_at: "2026-01-15T10:00:00.000Z",
    updated_at: "2026-01-15T10:00:00.000Z",
  },
  {
    id: "pat-b-1",
    clinic_id: CLINIC_B,
    created_by: DENTIST_B.id,
    full_name: "Roberto Alencar",
    birth_date: "1985-03-22",
    phone_e164: "+5511977772222",
    active: true,
    created_at: "2026-01-15T10:00:00.000Z",
    updated_at: "2026-01-15T10:00:00.000Z",
  },
];

function createTestRepo(nowRef?: { current: Date }) {
  return new InMemoryProsthesisRepository({
    users: [DENTIST_A, RECEPTIONIST_A, DENTIST_B, INACTIVE_USER_A, DENTIST_NO_CRO_A],
    getPatientById: async (actor, patientId) =>
      PATIENTS.find((p) => p.id === patientId && p.clinic_id === actor.user.clinic_id) ?? null,
    nowProvider: () => nowRef?.current ?? new Date("2026-11-20T12:00:00.000Z"),
  });
}

describe("InMemoryProsthesisRepository", () => {
  it("starts strictly empty without fictitious seed data", async () => {
    const repo = createTestRepo();
    const actor: ProsthesisActor = { user: RECEPTIONIST_A };
    await expect(repo.listOrders(actor)).resolves.toEqual([]);
  });

  it("enforces RBAC prosthesis:access for inactive users and dentists without CRO", async () => {
    const repo = createTestRepo();

    await expect(repo.listOrders({ user: INACTIVE_USER_A })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(repo.listOrders({ user: DENTIST_NO_CRO_A })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      repo.createOrder(
        { user: { ...RECEPTIONIST_A, roles: [] } },
        {
          patient_id: "pat-a-1",
          dentist_id: DENTIST_A.id,
          procedure_name: "Coroa protética sobre implante",
          prosthesis_type: "Coroa em Zircônia",
          laboratory_name: "Lab Prótese Belém",
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("enforces strict clinic_id isolation across reads, creation, transitions, and archiving", async () => {
    const repo = createTestRepo();
    const actorA: ProsthesisActor = { user: RECEPTIONIST_A };
    const actorB: ProsthesisActor = { user: DENTIST_B };

    const createdA = await repo.createOrder(actorA, {
      patient_id: "pat-a-1",
      dentist_id: DENTIST_A.id,
      procedure_name: "Coroa sobre dente 26",
      prosthesis_type: "Coroa E-max",
      laboratory_name: "Lab Central",
      tooth_fdi: "26",
      shade: "A2",
      cost_cents: toCents(42000),
      due_date: "2026-12-05",
    });

    // Clinic B cannot list, read, transition, or archive Clinic A's order
    await expect(repo.listOrders(actorB)).resolves.toEqual([]);
    await expect(repo.getById(actorB, createdA.id)).resolves.toBeNull();
    await expect(
      repo.transitionStatus(actorB, createdA.id, "enviado_laboratorio"),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(repo.archiveOrder(actorB, createdA.id)).rejects.toBeInstanceOf(NotFoundError);

    // Clinic A cannot create order referencing Clinic B's patient or dentist
    await expect(
      repo.createOrder(actorA, {
        patient_id: "pat-b-1",
        dentist_id: DENTIST_A.id,
        procedure_name: "Coroa em zircônia",
        prosthesis_type: "Coroa em Zircônia",
        laboratory_name: "Lab Central",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      repo.createOrder(actorA, {
        patient_id: "pat-a-1",
        dentist_id: DENTIST_B.id,
        procedure_name: "Coroa em zircônia",
        prosthesis_type: "Coroa em Zircônia",
        laboratory_name: "Lab Central",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("records sent_at, returned_at, and installed_at timestamps across column transitions", async () => {
    const clock = { current: new Date("2026-11-20T10:00:00.000Z") };
    const repo = createTestRepo(clock);
    const actor: ProsthesisActor = { user: DENTIST_A };

    const created = await repo.createOrder(actor, {
      patient_id: "pat-a-1",
      dentist_id: DENTIST_A.id,
      procedure_name: "Coroa protética sobre implante",
      prosthesis_type: "Coroa em Zircônia",
      laboratory_name: "Lab Sorriso Técnico",
      tooth_fdi: "11",
      shade: "A1",
      cost_cents: toCents(55000),
    });

    expect(created.status).toBe("solicitacao");
    expect(created.active).toBe(true);
    expect(created.sent_at).toBeUndefined();
    expect(created.returned_at).toBeUndefined();
    expect(created.installed_at).toBeUndefined();

    // Move to enviado_laboratorio
    clock.current = new Date("2026-11-21T14:30:00.000Z");
    const sent = await repo.transitionStatus(actor, created.id, "enviado_laboratorio");
    expect(sent.status).toBe("enviado_laboratorio");
    expect(sent.sent_at).toBe("2026-11-21T14:30:00.000Z");
    expect(sent.returned_at).toBeUndefined();
    expect(sent.installed_at).toBeUndefined();

    // Move to retornado_clinica
    clock.current = new Date("2026-11-25T09:15:00.000Z");
    const returned = await repo.transitionStatus(actor, created.id, "retornado_clinica");
    expect(returned.status).toBe("retornado_clinica");
    expect(returned.sent_at).toBe("2026-11-21T14:30:00.000Z");
    expect(returned.returned_at).toBe("2026-11-25T09:15:00.000Z");
    expect(returned.installed_at).toBeUndefined();

    // Move to instalado
    clock.current = new Date("2026-11-27T16:45:00.000Z");
    const installed = await repo.transitionStatus(actor, created.id, "instalado");
    expect(installed.status).toBe("instalado");
    expect(installed.sent_at).toBe("2026-11-21T14:30:00.000Z");
    expect(installed.returned_at).toBe("2026-11-25T09:15:00.000Z");
    expect(installed.installed_at).toBe("2026-11-27T16:45:00.000Z");

    // Moving back preserves existing timestamps
    clock.current = new Date("2026-11-28T08:00:00.000Z");
    const movedBack = await repo.transitionStatus(actor, created.id, "retornado_clinica");
    expect(movedBack.status).toBe("retornado_clinica");
    expect(movedBack.sent_at).toBe("2026-11-21T14:30:00.000Z");
    expect(movedBack.returned_at).toBe("2026-11-25T09:15:00.000Z");
    expect(movedBack.installed_at).toBe("2026-11-27T16:45:00.000Z");
  });

  it("soft-archives orders via active=false without hard delete and blocks edits/transitions on archived orders", async () => {
    const repo = createTestRepo();
    const actor: ProsthesisActor = { user: RECEPTIONIST_A };

    const created = await repo.createOrder(actor, {
      patient_id: "pat-a-1",
      dentist_id: DENTIST_A.id,
      treatment_plan_id: "plan-1",
      treatment_item_id: "item-1",
      procedure_name: "Prótese parcial removível",
      prosthesis_type: "Prótese Parcial Removível (PPR)",
      laboratory_name: "Lab Norte",
    });

    // Duplicate active link on same treatment_item_id is rejected
    await expect(
      repo.createOrder(actor, {
        patient_id: "pat-a-1",
        dentist_id: DENTIST_A.id,
        treatment_plan_id: "plan-1",
        treatment_item_id: "item-1",
        procedure_name: "Prótese parcial removível",
        prosthesis_type: "Prótese Parcial Removível (PPR)",
        laboratory_name: "Lab Norte",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const archived = await repo.archiveOrder(actor, created.id);
    expect(archived.active).toBe(false);

    // Hidden from default active list, preserved when includeInactive=true and via getById
    await expect(repo.listOrders(actor)).resolves.toEqual([]);
    const withArchived = await repo.listOrders(actor, { includeInactive: true });
    expect(withArchived).toHaveLength(1);
    expect(withArchived[0].id).toBe(created.id);
    expect(withArchived[0].active).toBe(false);

    const fetched = await repo.getById(actor, created.id);
    expect(fetched?.active).toBe(false);

    await expect(
      repo.transitionStatus(actor, created.id, "enviado_laboratorio"),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      repo.updateOrder(actor, created.id, {
        patient_id: "pat-a-1",
        dentist_id: DENTIST_A.id,
        procedure_name: "Alteração proibida",
        prosthesis_type: "PPR",
        laboratory_name: "Lab Norte",
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("selectApprovedProsthesisSuggestions", () => {
  it("selects only approved/in-execution plan items with triggers_prosthesis_lab=true lacking active orders", () => {
    const approvedPlan: TreatmentPlan = {
      id: "plan-approved",
      clinic_id: CLINIC_A,
      patient_id: "pat-a-1",
      dentist_id: DENTIST_A.id,
      created_by: DENTIST_A.id,
      status: "aprovado",
      subtotal_cents: toCents(135000),
      discount_cents: toCents(0),
      total_cents: toCents(135000),
      approved_at: "2026-11-20T12:00:00.000Z",
      created_at: "2026-11-19T12:00:00.000Z",
      updated_at: "2026-11-20T12:00:00.000Z",
    };

    const draftPlan: TreatmentPlan = {
      ...approvedPlan,
      id: "plan-draft",
      status: "rascunho",
      approved_at: undefined,
    };

    const items: TreatmentItem[] = [
      {
        id: "item-lab-open",
        clinic_id: CLINIC_A,
        treatment_plan_id: approvedPlan.id,
        procedure_code: "PROT-COR",
        procedure_name: "Coroa protética sobre dente/implante",
        tooth_fdi: "16" as ToothFDI,
        faces: [],
        quantity: 1,
        unit_price_cents: toCents(135000),
        unit_cost_cents: toCents(42000),
        triggers_prosthesis_lab: true,
        status: "planejado",
        created_at: "2026-11-19T12:00:00.000Z",
      },
      {
        id: "item-lab-already-ordered",
        clinic_id: CLINIC_A,
        treatment_plan_id: approvedPlan.id,
        procedure_code: "IMP-UNI",
        procedure_name: "Implante dentário unitário",
        tooth_fdi: "26" as ToothFDI,
        faces: [],
        quantity: 1,
        unit_price_cents: toCents(240000),
        triggers_prosthesis_lab: true,
        status: "planejado",
        created_at: "2026-11-19T12:00:00.000Z",
      },
      {
        id: "item-no-lab",
        clinic_id: CLINIC_A,
        treatment_plan_id: approvedPlan.id,
        procedure_code: "REST-RES",
        procedure_name: "Restauração em resina composta",
        tooth_fdi: "14" as ToothFDI,
        faces: ["O/I"],
        quantity: 1,
        unit_price_cents: toCents(22000),
        triggers_prosthesis_lab: false,
        status: "planejado",
        created_at: "2026-11-19T12:00:00.000Z",
      },
      {
        id: "item-from-draft",
        clinic_id: CLINIC_A,
        treatment_plan_id: draftPlan.id,
        procedure_code: "PROT-COR",
        procedure_name: "Coroa protética em rascunho",
        tooth_fdi: "21" as ToothFDI,
        faces: [],
        quantity: 1,
        unit_price_cents: toCents(135000),
        triggers_prosthesis_lab: true,
        status: "planejado",
        created_at: "2026-11-19T12:00:00.000Z",
      },
    ];

    const suggestions = selectApprovedProsthesisSuggestions([approvedPlan, draftPlan], items, [
      {
        id: "order-existing",
        clinic_id: CLINIC_A,
        created_by: RECEPTIONIST_A.id,
        patient_id: "pat-a-1",
        dentist_id: DENTIST_A.id,
        treatment_plan_id: approvedPlan.id,
        treatment_item_id: "item-lab-already-ordered",
        procedure_name: "Implante dentário unitário",
        prosthesis_type: "Prótese sobre Implante",
        laboratory_name: "Lab Central",
        status: "solicitacao",
        active: true,
        created_at: "2026-11-20T12:30:00.000Z",
        updated_at: "2026-11-20T12:30:00.000Z",
      },
    ]);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].item.id).toBe("item-lab-open");
    expect(suggestions[0].suggestedProsthesisType).toBe("Coroa protética");
    expect(suggestions[0].suggestedCostCents).toBe(42000);
  });
});
