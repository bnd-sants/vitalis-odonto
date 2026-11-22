import type { ISODateTime, LocalDate } from "@/shared/types/domain";
import { CLINIC_TIMEZONE, isValidLocalDate, parseLocalDateParts } from "@/shared/lib/date";

export const SLOT_STEP_MIN = 30;
export const DURATION_STEP_MIN = 15;
export const DEFAULT_DURATION_MIN = 30;
export const MIN_DURATION_MIN = 15;
export const MAX_DURATION_MIN = 240;

export const DURATION_OPTIONS = [15, 30, 45, 60, 75, 90, 120] as const;

export const GRID_START_HOUR = 8;
export const GRID_END_HOUR = 19; // última faixa exibida inicia às 18:30

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const GRID_SLOTS: readonly string[] = (() => {
  const slots: string[] = [];
  for (let hour = GRID_START_HOUR; hour < GRID_END_HOUR; hour += 1) {
    slots.push(`${String(hour).padStart(2, "0")}:00`);
    slots.push(`${String(hour).padStart(2, "0")}:30`);
  }
  return slots;
})();

export const START_TIME_OPTIONS: readonly string[] = (() => {
  const times: string[] = [];
  for (let hour = 7; hour <= 20; hour += 1) {
    for (let min = 0; min < 60; min += DURATION_STEP_MIN) {
      if (hour === 20 && min > 0) continue;
      times.push(`${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
    }
  }
  return times;
})();

function getZonedDateTimeParts(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  const rawHour = read("hour");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: read("minute"),
    second: read("second"),
  };
}

/** Validate `HH:mm` 24h time string. */
export function isValidTimeHHmm(value: string): boolean {
  return TIME_HHMM_REGEX.test(value);
}

/** Convert `LocalDate` + `HH:mm` in clinic timezone into an ISO UTC timestamp. */
export function localDateTimeToUtcIso(
  date: LocalDate,
  timeHHmm: string,
  timeZone: string = CLINIC_TIMEZONE,
): ISODateTime {
  const dateParts = parseLocalDateParts(date);
  const timeMatch = TIME_HHMM_REGEX.exec(timeHHmm);
  if (!dateParts || !timeMatch) {
    throw new RangeError(`Data ou horário inválido: ${date} ${timeHHmm}`);
  }

  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const desiredUtc = Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    hour,
    minute,
    0,
    0,
  );

  let guessMs = desiredUtc;
  for (let i = 0; i < 2; i += 1) {
    const zoned = getZonedDateTimeParts(new Date(guessMs), timeZone);
    const zonedAsUtc = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
      0,
    );
    const diff = zonedAsUtc - desiredUtc;
    guessMs -= diff;
    if (diff === 0) break;
  }

  return new Date(guessMs).toISOString();
}

/** Extract local `YYYY-MM-DD`, `HH:mm`, and minutes from midnight in clinic timezone. */
export function utcIsoToLocalParts(
  iso: ISODateTime,
  timeZone: string = CLINIC_TIMEZONE,
): { date: LocalDate; time: string; minutesFromMidnight: number } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Timestamp ISO inválido: ${iso}`);
  }
  const zoned = getZonedDateTimeParts(parsed, timeZone);
  const date =
    `${String(zoned.year).padStart(4, "0")}-${String(zoned.month).padStart(2, "0")}-${String(zoned.day).padStart(2, "0")}` as LocalDate;
  const time = `${String(zoned.hour).padStart(2, "0")}:${String(zoned.minute).padStart(2, "0")}`;
  return {
    date,
    time,
    minutesFromMidnight: zoned.hour * 60 + zoned.minute,
  };
}

/** Add minutes to an ISO UTC timestamp. */
export function addMinutesToUtcIso(iso: ISODateTime, minutes: number): ISODateTime {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) {
    throw new RangeError(`Timestamp ISO inválido: ${iso}`);
  }
  return new Date(ms + minutes * 60_000).toISOString();
}

/** Compute exact integer duration in minutes between two ISO UTC timestamps. */
export function getDurationMinutes(startsAt: ISODateTime, endsAt: ISODateTime): number {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return 0;
  }
  return Math.round((endMs - startMs) / 60_000);
}

/** Add/subtract calendar days on a `LocalDate` without timezone drift. */
export function addDaysToLocalDate(date: LocalDate, deltaDays: number): LocalDate {
  const parts = parseLocalDateParts(date);
  if (!parts) {
    throw new RangeError(`LocalDate inválido: ${date}`);
  }
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  const y = String(utc.getUTCFullYear()).padStart(4, "0");
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}` as LocalDate;
}

/** Return the 7 `LocalDate` values (Monday to Sunday) containing `anchorDate`. */
export function getWeekDates(anchorDate: LocalDate): LocalDate[] {
  const parts = parseLocalDateParts(anchorDate);
  if (!parts) {
    throw new RangeError(`LocalDate inválido: ${anchorDate}`);
  }
  const probe = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const jsDay = probe.getUTCDay(); // 0=Dom .. 6=Sáb
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = addDaysToLocalDate(anchorDate, offsetToMonday);

  return Array.from({ length: 7 }, (_, idx) => addDaysToLocalDate(monday, idx));
}

/** Format an ISO UTC timestamp as `DD/MM/YYYY` in clinic timezone. */
export function formatIsoDateBR(iso: ISODateTime, timeZone: string = CLINIC_TIMEZONE): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

/** Format an ISO UTC timestamp as `HH:mm` in clinic timezone. */
export function formatIsoTimeBR(iso: ISODateTime, timeZone: string = CLINIC_TIMEZONE): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(parsed);
}

/** Format `LocalDate` in long pt-BR form (e.g. "domingo, 22 de novembro de 2026"). */
export function formatLocalDateLongBR(date: LocalDate): string {
  if (!isValidLocalDate(date)) {
    return date;
  }
  const parts = parseLocalDateParts(date);
  if (!parts) return date;
  const utcMidday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 15, 0, 0));
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: CLINIC_TIMEZONE,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(utcMidday);
}

/** Format `LocalDate` as short weekday + DD/MM for week columns. */
export function formatLocalDateShortWeekdayBR(date: LocalDate): {
  weekday: string;
  dayMonth: string;
} {
  const parts = parseLocalDateParts(date);
  if (!parts) {
    return { weekday: "", dayMonth: date };
  }
  const utcMidday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 15, 0, 0));
  const weekday = new Intl.DateTimeFormat("pt-BR", {
    timeZone: CLINIC_TIMEZONE,
    weekday: "short",
  })
    .format(utcMidday)
    .replace(".", "");
  const dayMonth = `${String(parts.day).padStart(2, "0")}/${String(parts.month).padStart(2, "0")}`;
  return { weekday, dayMonth };
}
