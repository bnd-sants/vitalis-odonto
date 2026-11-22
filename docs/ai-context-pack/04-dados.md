# 4. Modelagem de Dados — Schema Enxuto

## 4.1 ER

```mermaid
erDiagram
  clinics ||--o{ users : possui
  clinics ||--o{ chairs : possui
  clinics ||--o{ patients : possui
  patients ||--o{ appointments : agenda
  users ||--o{ appointments : atende
  chairs ||--o{ appointments : reserva
  patients ||--o{ anamneses : versiona
  users ||--o{ anamneses : autoria
  patients ||--o{ clinical_evolutions : possui
  appointments |o--o{ clinical_evolutions : origina
  users ||--o{ clinical_evolutions : autoria
  patients ||--o{ odontogram_records : registra
  users ||--o{ odontogram_records : autoria
  patients ||--o{ treatment_plans : recebe
  users ||--o{ treatment_plans : planeja
  treatment_plans ||--o{ treatment_items : contem
  odontogram_records |o--o{ treatment_items : origina
  clinical_evolutions |o--o{ treatment_items : comprova
  treatment_plans ||--o{ transactions : parcela
  patients |o--o{ transactions : vincula
  treatment_items |o--o{ transactions : rateia

  clinics {
    string id PK
    string name
    string timezone
  }
  users {
    string id PK
    string clinic_id FK
    string auth_id
    string roles
  }
  chairs {
    string id PK
    string clinic_id FK
    string name
    boolean active
  }
  patients {
    string id PK
    string clinic_id FK
    string full_name
    date birth_date
    json guardian
  }
  appointments {
    string id PK
    string clinic_id FK
    string patient_id FK
    string dentist_id FK
    string chair_id FK
    datetime starts_at
    datetime ends_at
    string status
  }
  anamneses {
    string id PK
    string clinic_id FK
    string patient_id FK
    string author_id FK
    int version
    boolean is_current
  }
  clinical_evolutions {
    string id PK
    string clinic_id FK
    string patient_id FK
    string appointment_id FK
    string author_id FK
    text subjective
    text objective
    text assessment
    text plan
  }
  odontogram_records {
    string id PK
    string clinic_id FK
    string patient_id FK
    string tooth_fdi
    string_array faces
    boolean whole_tooth
    string state
    boolean active
  }
  treatment_plans {
    string id PK
    string clinic_id FK
    string patient_id FK
    string dentist_id FK
    string status
    int subtotal_cents
    int discount_cents
    int total_cents
  }
  treatment_items {
    string id PK
    string clinic_id FK
    string treatment_plan_id FK
    string odontogram_record_id FK
    string tooth_fdi
    string procedure_code
    int unit_price_cents
    string status
  }
  transactions {
    string id PK
    string clinic_id FK
    string patient_id FK
    string treatment_plan_id FK
    string kind
    string status
    int amount_cents
    date due_date
    int installment_no
  }
```

`chairs` e `clinical_evolutions` são necessários às regras; `ProcedureDefinition` pode ser catálogo TS na v1. Não criar tabela `pets` nem usar JSON clínico sem contrato.

## 4.2 Contratos TypeScript únicos

```ts
// src/shared/types/domain.ts — transporte neutro; ISO UTC em timestamptz.
export type ID = string;
export type ISODateTime = string;
export type LocalDate = string; // YYYY-MM-DD, sem timezone
export type Cents = number & { readonly __brand: "Cents" }; // safe integer >= 0

export interface Entity { id: ID; clinic_id: ID; created_at: ISODateTime }
export interface MutableEntity extends Entity { updated_at: ISODateTime }
export type UserRole = "dentista" | "recepcionista" | "gestor";

export interface Clinic { id: ID; name: string; timezone: "America/Sao_Paulo"; created_at: ISODateTime }
export interface Chair extends MutableEntity { name: string; active: boolean }
export interface User extends MutableEntity {
  auth_id: ID; full_name: string; email: string; roles: UserRole[];
  cro?: string; active: boolean; // cro obrigatório se roles contém dentista
}
export interface Guardian {
  full_name: string; relationship: string; phone_e164: string; cpf?: string;
}
export interface Patient extends MutableEntity {
  created_by: ID; full_name: string; cpf?: string; birth_date: LocalDate; phone_e164: string;
  email?: string; address?: string; guardian?: Guardian; active: boolean;
  // guardian obrigatório para menor/incapaz; não duplicar alertas clínicos aqui
}

export type AppointmentStatus =
  | "agendado" | "confirmado" | "em_atendimento"
  | "concluido" | "faltou" | "cancelado";
export interface Appointment extends MutableEntity {
  created_by: ID; patient_id: ID; dentist_id: ID; chair_id: ID;
  starts_at: ISODateTime; ends_at: ISODateTime;
  status: AppointmentStatus; reason?: string; notes?: string;
  arrived_at?: ISODateTime; whatsapp_clicked_at?: ISODateTime;
}

export type TriState = "sim" | "nao" | "desconhecido";
export type PregnancyStatus = TriState | "nao_se_aplica";
export interface Allergy { substance: string; reaction?: string; active: boolean }
export interface Medication { name: string; dosage?: string; active: boolean }
export interface Anamnesis extends Entity {
  patient_id: ID; author_id: ID; version: number; is_current: boolean;
  chief_complaint: string; allergies: Allergy[]; medications: Medication[];
  hypertension: TriState; diabetes: TriState; uses_anticoagulants: TriState;
  pregnancy: PregnancyStatus;
  medical_history?: string; dental_history?: string; notes?: string;
}
export interface ClinicalEvolution extends Entity {
  patient_id: ID; appointment_id?: ID; author_id: ID;
  subjective: string; objective: string; assessment: string; plan: string;
  supersedes_id?: ID; // adendo; original permanece imutável
}

export type ToothFDI = string & { readonly __brand: "ToothFDI" };
export const isToothFDI = (v: string): v is ToothFDI =>
  /^([1-4][1-8]|[5-8][1-5])$/.test(v);
export type ToothFace = "V" | "L/P" | "M" | "D" | "O/I";
export type ToothCondition =
  | "higido" | "cariado" | "restaurado" | "ausente"
  | "canal_endodontia" | "implante";
export type OdontogramVisualState = ToothCondition | "procedimento_planejado";
export interface OdontogramRecord extends Entity {
  patient_id: ID; created_by: ID; tooth_fdi: ToothFDI;
  faces: ToothFace[]; whole_tooth: boolean; state: ToothCondition;
  active: boolean; ended_at?: ISODateTime; notes?: string; supersedes_id?: ID;
}

export type TreatmentPlanStatus = "rascunho" | "aprovado" | "em_execucao" | "concluido";
export type TreatmentItemStatus = "planejado" | "em_execucao" | "concluido" | "cancelado";
export interface TreatmentPlan extends MutableEntity {
  patient_id: ID; dentist_id: ID; created_by: ID; status: TreatmentPlanStatus;
  subtotal_cents: Cents; discount_cents: Cents; total_cents: Cents;
  valid_until?: LocalDate; approved_by?: ID; approved_at?: ISODateTime;
}
export interface TreatmentItem extends Entity {
  treatment_plan_id: ID; odontogram_record_id?: ID; clinical_evolution_id?: ID;
  procedure_code: string; procedure_name: string;
  tooth_fdi?: ToothFDI; faces: ToothFace[]; // [] para procedimento sem face
  quantity: number; unit_price_cents: Cents; status: TreatmentItemStatus;
  completed_at?: ISODateTime;
}
export interface ProcedureDefinition { // catálogo local; item guarda snapshot
  code: string; name: string; default_price_cents: Cents;
  default_duration_min: number; requires_tooth: boolean; requires_faces: boolean;
}

export type TransactionKind = "receita" | "despesa";
export type TransactionStatus = "pendente" | "pago" | "cancelado";
export type PaymentMethod = "pix" | "cartao" | "dinheiro";
export interface Transaction extends MutableEntity {
  patient_id?: ID; treatment_plan_id?: ID; treatment_item_id?: ID;
  created_by: ID; kind: TransactionKind; status: TransactionStatus;
  description: string; category: string; amount_cents: Cents;
  due_date: LocalDate; paid_at?: ISODateTime; payment_method?: PaymentMethod;
  installment_no?: number; installment_count?: number;
  cancelled_at?: ISODateTime; cancel_reason?: string;
}
```

## 4.3 Invariantes de persistência/API

| Escopo | Constraint obrigatória |
|---|---|
| Tenant | Toda linha exceto `clinics` contém `clinic_id`; FKs compostas garantem mesmo tenant; auth filtra servidor/RLS, não só UI. |
| Enums/tipos | DB `CHECK/enum` idênticos às unions; `timestamptz` ↔ ISO; `date` local; JSON apenas para `guardian`, arrays e estruturas tipadas. |
| Paciente | `UNIQUE(clinic_id, cpf)` quando CPF presente; telefone validado E.164; responsável condicional validado no servidor. |
| Agenda | `ends_at > starts_at`; PostgreSQL `EXCLUDE USING gist` em `tstzrange` separadamente para `dentist_id` e `chair_id`, somente status ocupantes; `btree_gist`. |
| Anamnese | `UNIQUE(patient_id, version)`; única vigente via índice parcial `UNIQUE(patient_id) WHERE is_current`; troca de vigência transacional. |
| Odontograma | `CHECK` FDI equivalente a `isToothFDI`; faces válidas; `whole_tooth XOR faces não vazio` para condições clínicas; `ended_at` obrigatório ao encerrar achado. |
| Plano | `subtotal = Σ item`; `0 ≤ desconto ≤ subtotal`; `total = subtotal − desconto`; só rascunho editável; aprovação requer `approved_by/at` e itens válidos. |
| Execução | Item `concluido` exige `completed_at` + `clinical_evolution_id` compatível; plano concluído exige ≥1 item ativo e todos os itens ativos concluídos. |
| Parcelas | `UNIQUE(treatment_plan_id, installment_no)` para receitas de plano; `1 ≤ installment_no ≤ installment_count`; `Σ = total_cents`; aprovação + geração atômicas/idempotentes. |
| Transação | `amount_cents > 0`; `pago` exige `paid_at/payment_method` e baixa integral; `cancelado` exige `cancelled_at/cancel_reason`; pendente não possui dados de baixa. |
| Dinheiro | DB `bigint`; nunca `float`; TS aceita apenas `Number.isSafeInteger`; serializer bigint↔Cents explícito. |
| Histórico | Não apagar anamnese, evolução, odontograma ou transação; encerrar/adendar/cancelar preserva autor, data e origem. |

**Índices mínimos:** `appointments(clinic_id, starts_at)`; `anamneses(clinic_id, patient_id, is_current)`; `odontogram_records(clinic_id, patient_id, tooth_fdi, active)`; `transactions(clinic_id, status, due_date)`.

## 4.4 Regras derivadas (não persistir duplicado)

- Alertas = anamnese `is_current`; condição `sim` ou alergia/medicamento ativo; `desconhecido` gera aviso de completude.
- Estado visual = registros `active` + overlay `procedimento_planejado` dos itens não cancelados; encerrar condição não apaga registro.
- `subtotal/total` = itens e desconto; caixa realizado = transações `pago`; receber = `pendente`; status clínico ≠ status financeiro.
- Menoridade = `birth_date` na data local; não persistir `age` nem `is_minor`.
- Contato operacional = `guardian.phone_e164` para menor/incapaz; senão `patient.phone_e164`; entrada financeira = parcela 1, não campo duplicado.
