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
    byPatient: (clinicId: ID, patientId: ID) =>
      ["treatment-plans", clinicId, "patient", patientId] as const,
    detail: (clinicId: ID, planId: ID) => ["treatment-plans", clinicId, "detail", planId] as const,
    pendingItems: (clinicId: ID, patientId: ID) =>
      ["treatment-plans", clinicId, "pending-items", patientId] as const,
  },
  finance: {
    all: ["finance"] as const,
    transactions: (clinicId: ID, filters?: FinanceTransactionFilters) =>
      ["finance", clinicId, "transactions", filters ?? {}] as const,
  },
  settings: {
    all: ["settings"] as const,
    users: (clinicId: ID) => ["settings", clinicId, "users"] as const,
    chairs: (clinicId: ID) => ["settings", clinicId, "chairs"] as const,
  },
};
