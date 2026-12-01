-- Vitalis Odonto — Schema PostgreSQL + RLS (Prontidão de Produção)
-- Referência normativa: docs/ai-context-pack/04-dados.md
-- Este script define as tabelas multi-tenant por clinic_id, constraints de
-- integridade clínica/financeira, exclusão de sobreposição na agenda (GiST)
-- e políticas de Row Level Security (RLS).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  auth_id text NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  roles text[] NOT NULL CHECK (cardinality(roles) >= 1),
  cro text,
  commission_rate_bps integer CHECK (commission_rate_bps BETWEEN 0 AND 10000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  UNIQUE (clinic_id, email),
  CHECK (NOT ('dentista' = ANY(roles)) OR (cro IS NOT NULL AND length(trim(cro)) > 0))
);

CREATE TABLE chairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  name text NOT NULL,
  turnover_minutes integer NOT NULL DEFAULT 0 CHECK (turnover_minutes IN (0, 10, 15, 20, 30)),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id)
);

CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  created_by uuid NOT NULL,
  full_name text NOT NULL,
  cpf text,
  birth_date date NOT NULL,
  phone_e164 text NOT NULL,
  email text,
  address text,
  guardian jsonb,
  tags text[] NOT NULL DEFAULT '{}',
  quick_notes text,
  referral_source text,
  next_recall_date date,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  FOREIGN KEY (clinic_id, created_by) REFERENCES users(clinic_id, id)
);

CREATE UNIQUE INDEX uq_patients_clinic_cpf
  ON patients (clinic_id, cpf)
  WHERE cpf IS NOT NULL;

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  created_by uuid NOT NULL,
  patient_id uuid NOT NULL,
  dentist_id uuid NOT NULL,
  chair_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('agendado', 'confirmado', 'em_atendimento', 'concluido', 'faltou', 'cancelado')),
  reason text,
  notes text,
  arrived_at timestamptz,
  whatsapp_clicked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (clinic_id, created_by) REFERENCES users(clinic_id, id),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, dentist_id) REFERENCES users(clinic_id, id),
  FOREIGN KEY (clinic_id, chair_id) REFERENCES chairs(clinic_id, id),
  EXCLUDE USING gist (
    clinic_id WITH =,
    dentist_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('agendado', 'confirmado', 'em_atendimento')),
  EXCLUDE USING gist (
    clinic_id WITH =,
    chair_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('agendado', 'confirmado', 'em_atendimento'))
);

CREATE INDEX idx_appointments_clinic_starts_at ON appointments (clinic_id, starts_at);

CREATE TABLE anamneses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_id uuid NOT NULL,
  author_id uuid NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  is_current boolean NOT NULL DEFAULT true,
  chief_complaint text NOT NULL,
  allergies jsonb NOT NULL DEFAULT '[]',
  medications jsonb NOT NULL DEFAULT '[]',
  hypertension text NOT NULL CHECK (hypertension IN ('sim', 'nao', 'desconhecido')),
  diabetes text NOT NULL CHECK (diabetes IN ('sim', 'nao', 'desconhecido')),
  uses_anticoagulants text NOT NULL CHECK (uses_anticoagulants IN ('sim', 'nao', 'desconhecido')),
  pregnancy text NOT NULL CHECK (pregnancy IN ('sim', 'nao', 'desconhecido', 'nao_se_aplica')),
  medical_history text,
  dental_history text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, version),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, author_id) REFERENCES users(clinic_id, id)
);

CREATE UNIQUE INDEX uq_anamneses_current_per_patient
  ON anamneses (patient_id)
  WHERE is_current = true;

CREATE INDEX idx_anamneses_clinic_patient_current
  ON anamneses (clinic_id, patient_id, is_current);

CREATE TABLE clinical_evolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_id uuid NOT NULL,
  appointment_id uuid,
  author_id uuid NOT NULL,
  subjective text NOT NULL,
  objective text NOT NULL,
  assessment text NOT NULL,
  plan text NOT NULL,
  supersedes_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, appointment_id) REFERENCES appointments(clinic_id, id),
  FOREIGN KEY (clinic_id, author_id) REFERENCES users(clinic_id, id),
  FOREIGN KEY (clinic_id, supersedes_id) REFERENCES clinical_evolutions(clinic_id, id)
);

CREATE TABLE odontogram_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_id uuid NOT NULL,
  created_by uuid NOT NULL,
  tooth_fdi text NOT NULL CHECK (tooth_fdi ~ '^([1-4][1-8]|[5-8][1-5])$'),
  faces text[] NOT NULL DEFAULT '{}',
  whole_tooth boolean NOT NULL,
  state text NOT NULL CHECK (state IN ('higido', 'cariado', 'restaurado', 'ausente', 'canal_endodontia', 'implante')),
  active boolean NOT NULL DEFAULT true,
  ended_at timestamptz,
  notes text,
  supersedes_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  CHECK (whole_tooth <> (coalesce(array_length(faces, 1), 0) > 0)),
  CHECK (active = true OR ended_at IS NOT NULL),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, created_by) REFERENCES users(clinic_id, id)
);

CREATE INDEX idx_odontogram_clinic_patient_tooth
  ON odontogram_records (clinic_id, patient_id, tooth_fdi, active);

CREATE TABLE patient_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_id uuid NOT NULL,
  author_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('radiografia_periapical', 'radiografia_panoramica', 'tomografia', 'foto_intraoral', 'foto_extraoral', 'outro')),
  title text NOT NULL,
  exam_date date NOT NULL,
  tooth_fdi text CHECK (tooth_fdi IS NULL OR tooth_fdi ~ '^([1-4][1-8]|[5-8][1-5])$'),
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  storage_key text NOT NULL,
  notes text,
  active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  archived_by uuid,
  archive_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (active = true OR (archived_at IS NOT NULL AND archive_reason IS NOT NULL)),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, author_id) REFERENCES users(clinic_id, id),
  FOREIGN KEY (clinic_id, archived_by) REFERENCES users(clinic_id, id)
);

CREATE TABLE treatment_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_id uuid NOT NULL,
  dentist_id uuid NOT NULL,
  created_by uuid NOT NULL,
  title text,
  comparison_group_id uuid,
  parent_plan_id uuid,
  status text NOT NULL CHECK (status IN ('rascunho', 'aprovado', 'em_execucao', 'concluido')),
  subtotal_cents bigint NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents bigint NOT NULL CHECK (discount_cents >= 0 AND discount_cents <= subtotal_cents),
  discount_reason text,
  total_cents bigint NOT NULL CHECK (total_cents = subtotal_cents - discount_cents),
  valid_until date,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, dentist_id) REFERENCES users(clinic_id, id),
  FOREIGN KEY (clinic_id, created_by) REFERENCES users(clinic_id, id),
  FOREIGN KEY (clinic_id, approved_by) REFERENCES users(clinic_id, id)
);

CREATE TABLE treatment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  treatment_plan_id uuid NOT NULL,
  odontogram_record_id uuid,
  clinical_evolution_id uuid,
  procedure_code text NOT NULL,
  procedure_name text NOT NULL,
  tooth_fdi text CHECK (tooth_fdi IS NULL OR tooth_fdi ~ '^([1-4][1-8]|[5-8][1-5])$'),
  faces text[] NOT NULL DEFAULT '{}',
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents bigint NOT NULL CHECK (unit_price_cents >= 0),
  unit_cost_cents bigint CHECK (unit_cost_cents IS NULL OR unit_cost_cents >= 0),
  status text NOT NULL CHECK (status IN ('planejado', 'em_execucao', 'concluido', 'cancelado')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, id),
  CHECK (status <> 'concluido' OR (completed_at IS NOT NULL AND clinical_evolution_id IS NOT NULL)),
  FOREIGN KEY (clinic_id, treatment_plan_id) REFERENCES treatment_plans(clinic_id, id),
  FOREIGN KEY (clinic_id, odontogram_record_id) REFERENCES odontogram_records(clinic_id, id),
  FOREIGN KEY (clinic_id, clinical_evolution_id) REFERENCES clinical_evolutions(clinic_id, id)
);

CREATE TABLE transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  patient_id uuid,
  treatment_plan_id uuid,
  treatment_item_id uuid,
  created_by uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('receita', 'despesa')),
  status text NOT NULL CHECK (status IN ('pendente', 'pago', 'cancelado')),
  description text NOT NULL,
  category text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  due_date date NOT NULL,
  paid_at timestamptz,
  payment_method text CHECK (payment_method IN ('pix', 'cartao', 'dinheiro')),
  installment_no integer CHECK (installment_no IS NULL OR installment_no >= 1),
  installment_count integer CHECK (installment_count IS NULL OR installment_count >= 1),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'pago' OR (paid_at IS NOT NULL AND payment_method IS NOT NULL)),
  CHECK (status <> 'cancelado' OR (cancelled_at IS NOT NULL AND cancel_reason IS NOT NULL)),
  CHECK (status <> 'pendente' OR (paid_at IS NULL AND payment_method IS NULL)),
  FOREIGN KEY (clinic_id, patient_id) REFERENCES patients(clinic_id, id),
  FOREIGN KEY (clinic_id, treatment_plan_id) REFERENCES treatment_plans(clinic_id, id),
  FOREIGN KEY (clinic_id, treatment_item_id) REFERENCES treatment_items(clinic_id, id),
  FOREIGN KEY (clinic_id, created_by) REFERENCES users(clinic_id, id)
);

CREATE UNIQUE INDEX uq_transactions_plan_installment
  ON transactions (treatment_plan_id, installment_no)
  WHERE treatment_plan_id IS NOT NULL AND installment_no IS NOT NULL;

CREATE INDEX idx_transactions_clinic_status_due
  ON transactions (clinic_id, status, due_date);

-- Row Level Security (isolamento por tenant via app.clinic_id no JWT/sessão do backend)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE chairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE anamneses ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical_evolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE odontogram_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE treatment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE treatment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_users ON users
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_chairs ON chairs
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_patients ON patients
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_appointments ON appointments
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_anamneses ON anamneses
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_evolutions ON clinical_evolutions
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_odontogram ON odontogram_records
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_images ON patient_images
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_plans ON treatment_plans
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_items ON treatment_items
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
CREATE POLICY tenant_isolation_transactions ON transactions
  USING (clinic_id = current_setting('app.clinic_id', true)::uuid);
