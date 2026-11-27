import type { ISODateTime, LocalDate } from "@/shared/types/domain";

export const CLINIC_TIMEZONE = "America/Sao_Paulo" as const;

const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse `YYYY-MM-DD` components if calendar-valid; returns `null` otherwise. */
export function parseLocalDateParts(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = LOCAL_DATE_REGEX.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/** Validate a `LocalDate` string (`YYYY-MM-DD`, calendar-valid). */
export function isValidLocalDate(value: string): value is LocalDate {
  return parseLocalDateParts(value) !== null;
}

/** Format a valid `Date` as `YYYY-MM-DD` in the given IANA timezone. */
function formatDateInTimeZone(date: Date, timeZone: string): LocalDate {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date) as LocalDate;
}

/** Return the current local date (`YYYY-MM-DD`) in the clinic timezone. */
export function getTodayLocalDate(
  now: Date = new Date(),
  timeZone: string = CLINIC_TIMEZONE,
): LocalDate {
  return formatDateInTimeZone(now, timeZone);
}

/** Convert an ISO UTC timestamp (`paid_at`, etc.) into a `LocalDate` (`YYYY-MM-DD`) in `timeZone`. */
export function isoToLocalDate(iso: ISODateTime, timeZone: string = CLINIC_TIMEZONE): LocalDate {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Timestamp ISO inválido para data local: "${iso}".`);
  }
  return formatDateInTimeZone(parsed, timeZone);
}

/** Add calendar months to a `LocalDate` clamping month-end days cleanly (no timezone drift). */
export function addMonthsToLocalDate(date: LocalDate, months: number): LocalDate {
  const parts = parseLocalDateParts(date);
  if (!parts) {
    throw new RangeError(`Data base inválida para cálculo mensal: "${date}".`);
  }
  const zeroBasedMonth = parts.month - 1 + months;
  const targetYear = parts.year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = (((zeroBasedMonth % 12) + 12) % 12) + 1;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(parts.day, lastDayOfTargetMonth);

  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}` as LocalDate;
}

/** Calculate full completed years between `birthDate` and `referenceDate` (defaults to clinic today). */
export function calculateAgeYears(
  birthDate: LocalDate,
  referenceDate: LocalDate = getTodayLocalDate(),
): number {
  const birth = parseLocalDateParts(birthDate);
  const ref = parseLocalDateParts(referenceDate);
  if (!birth || !ref) {
    throw new RangeError("Data inválida para cálculo de idade.");
  }

  let age = ref.year - birth.year;
  const hadBirthdayThisYear =
    ref.month > birth.month || (ref.month === birth.month && ref.day >= birth.day);
  if (!hadBirthdayThisYear) {
    age -= 1;
  }
  return age;
}

/** Derived minor check from `birth_date` on local date; never persisted on `Patient`. */
export function isMinor(
  birthDate: LocalDate,
  referenceDate: LocalDate = getTodayLocalDate(),
): boolean {
  return calculateAgeYears(birthDate, referenceDate) < 18;
}

/** Format `YYYY-MM-DD` as `DD/MM/YYYY` without timezone shifting. */
export function formatLocalDateBR(date: LocalDate): string {
  const parts = parseLocalDateParts(date);
  if (!parts) {
    return date;
  }
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  return `${dd}/${mm}/${parts.year}`;
}

/** Format an ISO UTC timestamp in pt-BR using the clinic timezone. */
export function formatISODateTimeBR(iso: ISODateTime, timeZone: string = CLINIC_TIMEZONE): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    dateStyle: "short",
    timeStyle: "short",
  }).format(parsed);
}
