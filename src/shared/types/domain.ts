// Contratos normativos de domínio — Vitalis Odonto (docs/ai-context-pack/04-dados.md)
// Transporte neutro; ISO UTC em timestamptz.

export type ID = string;
export type ISODateTime = string;
export type LocalDate = string; // YYYY-MM-DD, sem timezone
export type Cents = number & { readonly __brand: "Cents" }; // safe integer >= 0
export type BasisPoints = number; // inteiro seguro 0..10000 (10000 = 100%, 250 = 2,5%)

export interface Entity {
  id: ID;
  clinic_id: ID;
  created_at: ISODateTime;
}

export interface MutableEntity extends Entity {
  updated_at: ISODateTime;
}

export type UserRole = "dentista" | "recepcionista" | "gestor";

export interface Clinic {
  id: ID;
  name: string;
  timezone: "America/Sao_Paulo";
  created_at: ISODateTime;
}

export interface Chair extends MutableEntity {
  name: string;
  active: boolean;
  turnover_minutes?: number; // buffer de higienização exclusivo da cadeira (0, 10, 15, 20 ou 30 min)
}

export interface User extends MutableEntity {
  auth_id: ID;
  full_name: string;
  email: string;
  roles: UserRole[];
  cro?: string; // obrigatório se roles contém dentista
  commission_rate_bps?: BasisPoints; // comissão padrão do dentista em basis points (0..10000)
  active: boolean;
}

export interface Guardian {
  full_name: string;
  relationship: string;
  phone_e164: string;
  cpf?: string;
}

export type PatientTagCode =
  | "ortodontia"
  | "prioridade"
  | "atencao_especial"
  | "retorno"
  | "pendencia_financeira"
  | "implante_protese";

export interface Patient extends MutableEntity {
  created_by: ID;
  full_name: string;
  cpf?: string;
  birth_date: LocalDate;
  phone_e164: string;
  email?: string;
  address?: string;
  guardian?: Guardian;
  tags?: PatientTagCode[];
  quick_notes?: string;
  referral_source?: string;
  next_recall_date?: LocalDate;
  active: boolean;
  // guardian obrigatório para menor/incapaz; não duplicar alertas clínicos aqui
}

export type AppointmentStatus =
  "agendado" | "confirmado" | "em_atendimento" | "concluido" | "faltou" | "cancelado";

export interface Appointment extends MutableEntity {
  created_by: ID;
  patient_id: ID;
  dentist_id: ID;
  chair_id: ID;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  status: AppointmentStatus;
  reason?: string;
  notes?: string;
  arrived_at?: ISODateTime;
  whatsapp_clicked_at?: ISODateTime;
}

export type ScheduleBlockRecurrence = "none" | "daily" | "weekly";
export type ScheduleBlockTone = "slate" | "amber" | "blue" | "rose" | "emerald";

export interface ScheduleBlock extends MutableEntity {
  created_by: ID;
  dentist_id?: ID;
  chair_id?: ID;
  title: string;
  notes?: string;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  recurrence: ScheduleBlockRecurrence;
  recurrence_until?: LocalDate;
  color_tone: ScheduleBlockTone;
  active: boolean;
}

export type TriState = "sim" | "nao" | "desconhecido";
export type PregnancyStatus = TriState | "nao_se_aplica";

export interface Allergy {
  substance: string;
  reaction?: string;
  active: boolean;
}

export interface Medication {
  name: string;
  dosage?: string;
  active: boolean;
}

export interface Anamnesis extends Entity {
  patient_id: ID;
  author_id: ID;
  version: number;
  is_current: boolean;
  chief_complaint: string;
  allergies: Allergy[];
  medications: Medication[];
  hypertension: TriState;
  diabetes: TriState;
  uses_anticoagulants: TriState;
  pregnancy: PregnancyStatus;
  medical_history?: string;
  dental_history?: string;
  notes?: string;
}

export interface ClinicalEvolution extends Entity {
  patient_id: ID;
  appointment_id?: ID;
  author_id: ID;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  supersedes_id?: ID; // adendo; original permanece imutável
}

export type ToothFDI = string & { readonly __brand: "ToothFDI" };
export const isToothFDI = (v: string): v is ToothFDI => /^([1-4][1-8]|[5-8][1-5])$/.test(v);

export type ToothFace = "V" | "L/P" | "M" | "D" | "O/I";

export type ToothCondition =
  "higido" | "cariado" | "restaurado" | "ausente" | "canal_endodontia" | "implante";

export type OdontogramVisualState = ToothCondition | "procedimento_planejado";

export interface OdontogramRecord extends Entity {
  patient_id: ID;
  created_by: ID;
  tooth_fdi: ToothFDI;
  faces: ToothFace[];
  whole_tooth: boolean;
  state: ToothCondition;
  active: boolean;
  ended_at?: ISODateTime;
  notes?: string;
  supersedes_id?: ID;
}

export type TreatmentPlanStatus = "rascunho" | "aprovado" | "em_execucao" | "concluido";
export type TreatmentItemStatus = "planejado" | "em_execucao" | "concluido" | "cancelado";

export interface TreatmentPlan extends MutableEntity {
  patient_id: ID;
  dentist_id: ID;
  created_by: ID;
  title?: string; // rótulo opcional p/ orçamento comparativo (ex.: Opção A — Resina)
  comparison_group_id?: ID; // agrupa opções alternativas lado a lado
  parent_plan_id?: ID; // referência opcional quando derivado de aprovação parcial/revisão
  status: TreatmentPlanStatus;
  subtotal_cents: Cents;
  discount_cents: Cents;
  discount_reason?: string; // obrigatório quando desconto excede teto auditável da clínica
  total_cents: Cents;
  valid_until?: LocalDate;
  approved_by?: ID;
  approved_at?: ISODateTime;
}

export interface TreatmentItem extends Entity {
  treatment_plan_id: ID;
  odontogram_record_id?: ID;
  clinical_evolution_id?: ID;
  procedure_code: string;
  procedure_name: string;
  tooth_fdi?: ToothFDI;
  faces: ToothFace[]; // [] para procedimento sem face
  quantity: number;
  unit_price_cents: Cents;
  unit_cost_cents?: Cents; // snapshot do custo operacional/lab para margem e comissão
  triggers_prosthesis_lab?: boolean;
  status: TreatmentItemStatus;
  completed_at?: ISODateTime;
}

export interface ProcedureDefinition {
  // catálogo da clínica; item do plano guarda snapshot imutável
  id?: ID;
  clinic_id?: ID;
  code: string;
  name: string;
  specialty?: string;
  default_price_cents: Cents;
  cost_cents?: Cents;
  default_duration_min: number;
  requires_tooth: boolean;
  requires_faces: boolean;
  triggers_prosthesis_lab?: boolean;
  active?: boolean;
}

export type PatientDocumentType = "receituario" | "atestado" | "tcle" | "contrato";

export interface PrescriptionLineItem {
  medication: string;
  dosage: string;
  duration?: string;
  instructions?: string;
}

export interface PatientDocument extends Entity {
  patient_id: ID;
  author_id: ID;
  treatment_plan_id?: ID;
  type: PatientDocumentType;
  title: string;
  body: string;
  metadata?: {
    prescription_items?: PrescriptionLineItem[];
    certificate_days?: number;
    certificate_period?: string;
    cid_code?: string;
    cid_authorized?: boolean;
  };
}

export type TransactionKind = "receita" | "despesa";
export type TransactionStatus = "pendente" | "pago" | "cancelado";
export type PaymentMethod = "pix" | "cartao" | "dinheiro";

export interface Transaction extends MutableEntity {
  patient_id?: ID;
  treatment_plan_id?: ID;
  treatment_item_id?: ID;
  created_by: ID;
  kind: TransactionKind;
  status: TransactionStatus;
  description: string;
  category: string;
  amount_cents: Cents;
  due_date: LocalDate;
  paid_at?: ISODateTime;
  payment_method?: PaymentMethod;
  installment_no?: number;
  installment_count?: number;
  cancelled_at?: ISODateTime;
  cancel_reason?: string;
}

export interface ClinicFinancePolicy {
  clinic_id: ID;
  discount_audit_threshold_bps: BasisPoints; // ex.: 1000 = 10%
  mdr_bps_by_method: Record<PaymentMethod, BasisPoints>; // ex.: cartao = 350 (3,5%)
  updated_at: ISODateTime;
}

export type CashShift = "manha" | "tarde" | "integral";

export interface CashClosing extends Entity {
  closed_by: ID;
  closing_date: LocalDate;
  shift: CashShift;
  expected_by_method_cents: Record<PaymentMethod, Cents>;
  counted_by_method_cents: Record<PaymentMethod, Cents>;
  expected_total_cents: Cents;
  counted_total_cents: Cents;
  discrepancy_cents: number; // counted - expected (inteiro com sinal)
  justification?: string; // obrigatório quando discrepancy_cents !== 0
}

export type ProsthesisOrderStatus =
  "solicitacao" | "enviado_laboratorio" | "retornado_clinica" | "instalado";

export interface ProsthesisOrder extends MutableEntity {
  created_by: ID;
  patient_id: ID;
  dentist_id: ID;
  treatment_plan_id?: ID;
  treatment_item_id?: ID;
  tooth_fdi?: ToothFDI;
  procedure_name: string;
  prosthesis_type: string;
  laboratory_name: string;
  shade?: string;
  cost_cents?: Cents;
  due_date?: LocalDate;
  status: ProsthesisOrderStatus;
  notes?: string;
  sent_at?: ISODateTime;
  returned_at?: ISODateTime;
  installed_at?: ISODateTime;
  active: boolean;
}

export type PatientImageCategory =
  | "radiografia_periapical"
  | "radiografia_panoramica"
  | "tomografia"
  | "foto_intraoral"
  | "foto_extraoral"
  | "outro";

export interface PatientImage extends Entity {
  patient_id: ID;
  author_id: ID;
  category: PatientImageCategory;
  title: string;
  exam_date: LocalDate;
  tooth_fdi?: ToothFDI;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  data_url: string;
  notes?: string;
  active: boolean;
  archived_at?: ISODateTime;
  archived_by?: ID;
  archive_reason?: string;
}
