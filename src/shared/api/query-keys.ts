import type {
  ID,
  LocalDate,
  PatientTagCode,
  TransactionKind,
  TransactionStatus,
} from "@/shared/types/domain";

export interface FinanceTransactionFilters {
  status?: TransactionStatus | "all";
  kind?: TransactionKind | "all";
  fromDate?: LocalDate;
  toDate?: LocalDate;
  patientId?: ID;
}

export const queryKeys = {
  auth: {
    session: ["auth", "session"] as const,
  },
  patients: {
    all: ["patients"] as const,
    list: (
      clinicId: ID,
      filters?: { search?: string; includeInactive?: boolean; tag?: PatientTagCode | "all" },
    ) => ["patients", clinicId, "list", filters ?? {}] as const,
    detail: (clinicId: ID, patientId: ID) => ["patients", clinicId, "detail", patientId] as const,
  },
  schedule: {
    all: ["schedule"] as const,
    appointments: (
      clinicId: ID,
      filters?: {
        fromDate?: string;
        toDate?: string;
        dentistId?: string;
        chairId?: string;
        status?: string;
        search?: string;
      },
    ) => ["schedule", clinicId, "appointments", filters ?? {}] as const,
    blocks: (clinicId: ID, filters?: { fromDate?: string; toDate?: string }) =>
      ["schedule", clinicId, "blocks", filters ?? {}] as const,
    chairs: (clinicId: ID) => ["schedule", clinicId, "chairs"] as const,
    dentists: (clinicId: ID) => ["schedule", clinicId, "dentists"] as const,
  },
  clinical: {
    all: ["clinical"] as const,
    anamnesisCurrent: (clinicId: ID, patientId: ID) =>
      ["clinical", clinicId, "anamnesis", patientId, "current"] as const,
    anamnesisAlertSummary: (clinicId: ID, patientId: ID) =>
      ["clinical", clinicId, "anamnesis", patientId, "alert-summary"] as const,
    anamnesisVersions: (clinicId: ID, patientId: ID) =>
      ["clinical", clinicId, "anamnesis", patientId, "versions"] as const,
    evolutions: (clinicId: ID, patientId: ID) =>
      ["clinical", clinicId, "evolutions", patientId] as const,
  },
  odontogram: {
    all: ["odontogram"] as const,
    records: (clinicId: ID, patientId: ID) =>
      ["odontogram", clinicId, "records", patientId] as const,
    preliminaryPlanItems: (clinicId: ID, patientId: ID) =>
      ["odontogram", clinicId, "preliminary-plan-items", patientId] as const,
  },
  treatmentPlans: {
    all: ["treatment-plans"] as const,
    byClinic: (clinicId: ID) => ["treatment-plans", clinicId, "clinic"] as const,
    byPatient: (clinicId: ID, patientId: ID) =>
      ["treatment-plans", clinicId, "patient", patientId] as const,
    detail: (clinicId: ID, planId: ID) => ["treatment-plans", clinicId, "detail", planId] as const,
    pendingItems: (clinicId: ID, patientId: ID) =>
      ["treatment-plans", clinicId, "pending-items", patientId] as const,
  },
  documents: {
    all: ["documents"] as const,
    byPatient: (clinicId: ID, patientId: ID) =>
      ["documents", clinicId, "patient", patientId] as const,
    detail: (clinicId: ID, docId: ID) => ["documents", clinicId, "detail", docId] as const,
  },
  imaging: {
    all: ["imaging"] as const,
    byPatient: (clinicId: ID, patientId: ID, includeArchived?: boolean) =>
      [
        "imaging",
        clinicId,
        "patient",
        patientId,
        { includeArchived: Boolean(includeArchived) },
      ] as const,
  },
  finance: {
    all: ["finance"] as const,
    transactions: (clinicId: ID, filters?: FinanceTransactionFilters) =>
      ["finance", clinicId, "transactions", filters ?? {}] as const,
    closings: (clinicId: ID) => ["finance", clinicId, "closings"] as const,
    commissions: (clinicId: ID, filters?: { fromDate?: LocalDate; toDate?: LocalDate }) =>
      ["finance", clinicId, "commissions", filters ?? {}] as const,
  },
  prosthesis: {
    all: ["prosthesis"] as const,
    orders: (clinicId: ID) => ["prosthesis", clinicId, "orders"] as const,
  },
  opportunities: {
    all: ["opportunities"] as const,
    list: (clinicId: ID, staleDays?: number) =>
      ["opportunities", clinicId, "list", staleDays ?? 3] as const,
  },
  settings: {
    all: ["settings"] as const,
    users: (clinicId: ID) => ["settings", clinicId, "users"] as const,
    chairs: (clinicId: ID) => ["settings", clinicId, "chairs"] as const,
    catalog: (clinicId: ID, includeInactive?: boolean) =>
      ["settings", clinicId, "catalog", Boolean(includeInactive)] as const,
    financePolicy: (clinicId: ID) => ["settings", clinicId, "finance-policy"] as const,
  },
};
