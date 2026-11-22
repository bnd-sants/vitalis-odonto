import type { ISODateTime, Patient } from "@/shared/types/domain";
import { getOperationalPhone, normalizePhoneToE164 } from "@/shared/lib/phone";
import { formatIsoDateBR, formatIsoTimeBR } from "@/features/schedule/lib/schedule-time";

export interface WhatsAppRecipient {
  isGuardian: boolean;
  recipientName: string;
  patientName: string;
  phoneE164: string;
  digits: string;
}

export interface WhatsAppConfirmationParams {
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">;
  clinicName: string;
  dentistName: string;
  startsAt: ISODateTime;
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  const first = trimmed.split(/\s+/)[0];
  return first || trimmed;
}

/**
 * Resolve WhatsApp recipient (AG-07):
 * uses `guardian.phone_e164` for minor/incapable patients, otherwise `patient.phone_e164`.
 */
export function resolveWhatsAppRecipient(
  patient: Pick<Patient, "full_name" | "birth_date" | "phone_e164" | "guardian">,
): WhatsAppRecipient {
  const rawPhone = getOperationalPhone(patient);
  const normalizedPhone = normalizePhoneToE164(rawPhone) ?? rawPhone;
  const digits = normalizedPhone.replace(/\D/g, "");
  const useGuardianGreeting = Boolean(patient.guardian?.phone_e164);

  return {
    isGuardian: useGuardianGreeting,
    recipientName:
      useGuardianGreeting && patient.guardian
        ? patient.guardian.full_name.trim()
        : getFirstName(patient.full_name),
    patientName: patient.full_name.trim(),
    phoneE164: normalizedPhone,
    digits,
  };
}

/**
 * Build non-clinical WhatsApp confirmation message (AG-08).
 * Never includes reason, clinical notes, diagnoses, or procedures.
 */
export function buildWhatsAppConfirmationMessage({
  patient,
  clinicName,
  dentistName,
  startsAt,
}: WhatsAppConfirmationParams): string {
  const recipient = resolveWhatsAppRecipient(patient);
  const data = formatIsoDateBR(startsAt);
  const hora = formatIsoTimeBR(startsAt);

  if (recipient.isGuardian) {
    return `Olá, ${recipient.recipientName}. A consulta de ${recipient.patientName} na ${clinicName} está agendada para ${data} às ${hora}, com ${dentistName}. Responda SIM para confirmar.`;
  }

  return `Olá, ${recipient.recipientName}. Sua consulta na ${clinicName} está agendada para ${data} às ${hora}, com ${dentistName}. Responda SIM para confirmar.`;
}

/** Build manual `https://wa.me/<digits>?text=<encoded>` URL without clinical data (AG-07/AG-08). */
export function buildWhatsAppConfirmationUrl(params: WhatsAppConfirmationParams): {
  url: string;
  message: string;
  recipient: WhatsAppRecipient;
} {
  const recipient = resolveWhatsAppRecipient(params.patient);
  if (!recipient.digits) {
    throw new Error("Telefone operacional inválido para WhatsApp.");
  }
  const message = buildWhatsAppConfirmationMessage(params);
  const url = `https://wa.me/${recipient.digits}?text=${encodeURIComponent(message)}`;
  return { url, message, recipient };
}
