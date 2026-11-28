import type { Patient, PatientTagCode } from "@/shared/types/domain";
import { isMinor } from "@/shared/lib/date";
import { formatPhoneBR } from "@/shared/lib/phone";
import {
  formatCPF,
  patientInputSchema,
  type PatientInput,
  type ValidatedPatientPayload,
} from "@/shared/lib/validation";

export { patientInputSchema, type PatientInput, type ValidatedPatientPayload };

export interface PatientFormValues {
  full_name: string;
  cpf: string;
  birth_date: string;
  phone_e164: string;
  email: string;
  address: string;
  requires_guardian: boolean;
  guardian: {
    full_name: string;
    relationship: string;
    phone_e164: string;
    cpf: string;
  };
  tags: PatientTagCode[];
  quick_notes: string;
  referral_source: string;
  next_recall_date: string;
  active: boolean;
}

export function patientToFormValues(patient?: Patient | null): PatientFormValues {
  if (!patient) {
    return {
      full_name: "",
      cpf: "",
      birth_date: "",
      phone_e164: "",
      email: "",
      address: "",
      requires_guardian: false,
      guardian: {
        full_name: "",
        relationship: "",
        phone_e164: "",
        cpf: "",
      },
      tags: [],
      quick_notes: "",
      referral_source: "",
      next_recall_date: "",
      active: true,
    };
  }

  const adultWithGuardian = !isMinor(patient.birth_date) && Boolean(patient.guardian);

  return {
    full_name: patient.full_name,
    cpf: patient.cpf ? formatCPF(patient.cpf) : "",
    birth_date: patient.birth_date,
    phone_e164: formatPhoneBR(patient.phone_e164),
    email: patient.email ?? "",
    address: patient.address ?? "",
    requires_guardian: adultWithGuardian,
    guardian: {
      full_name: patient.guardian?.full_name ?? "",
      relationship: patient.guardian?.relationship ?? "",
      phone_e164: patient.guardian?.phone_e164 ? formatPhoneBR(patient.guardian.phone_e164) : "",
      cpf: patient.guardian?.cpf ? formatCPF(patient.guardian.cpf) : "",
    },
    tags: patient.tags ? [...patient.tags] : [],
    quick_notes: patient.quick_notes ?? "",
    referral_source: patient.referral_source ?? "",
    next_recall_date: patient.next_recall_date ?? "",
    active: patient.active,
  };
}
