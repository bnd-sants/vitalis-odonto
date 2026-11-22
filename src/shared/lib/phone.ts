import type { Patient } from "@/shared/types/domain";

const E164_GENERAL_REGEX = /^\+[1-9]\d{7,14}$/;
const E164_BR_REGEX = /^\+55[1-9][1-9]\d{8,9}$/;

/** Check strict E.164 format (with stricter DDD + length check when country code is +55). */
export function isValidE164(phone: string): boolean {
  if (!E164_GENERAL_REGEX.test(phone)) {
    return false;
  }
  if (phone.startsWith("+55")) {
    return E164_BR_REGEX.test(phone);
  }
  return true;
}

/**
 * Normalize user-typed Brazilian or international phone input into E.164 (e.g. `+5511987654321`).
 * Returns `null` when the input cannot form a valid phone number.
 */
export function normalizePhoneToE164(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) {
    return null;
  }

  let candidate: string;
  if (trimmed.startsWith("+")) {
    candidate = `+${digits}`;
  } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    candidate = `+${digits}`;
  } else if (digits.length === 10 || digits.length === 11) {
    candidate = `+55${digits}`;
  } else {
    return null;
  }

  return isValidE164(candidate) ? candidate : null;
}

/** Format an E.164 phone for display in pt-BR UI. */
export function formatPhoneBR(phoneE164: string): string {
  const brMatch = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(phoneE164);
  if (!brMatch) {
    return phoneE164;
  }
  return `(${brMatch[1]}) ${brMatch[2]}-${brMatch[3]}`;
}

/**
 * Operational contact rule (04-dados.md):
 * returns `guardian.phone_e164` for minor/incapable patients, otherwise `patient.phone_e164`.
 */
export function getOperationalPhone(
  patient: Pick<Patient, "birth_date" | "phone_e164" | "guardian">,
): string {
  if (patient.guardian?.phone_e164) {
    return patient.guardian.phone_e164;
  }
  return patient.phone_e164;
}
