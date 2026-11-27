import type { Cents } from "@/shared/types/domain";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Type guard guaranteeing a non-negative safe integer for monetary cents. */
export function isValidCents(value: unknown): value is Cents {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Brand an integer amount into `Cents`; rejects floats, negatives, and unsafe integers. */
export function toCents(value: number): Cents {
  if (!isValidCents(value)) {
    throw new RangeError(`Valor monetário inválido em centavos: ${String(value)}`);
  }
  return value;
}

/** Format `Cents` as BRL currency string (pt-BR). */
export function formatCentsToBRL(cents: Cents): string {
  return brlFormatter.format(cents / 100);
}

/** Format a signed safe integer cent amount (such as cashflow net balance) as BRL. */
export function formatSignedCentsToBRL(signedCents: number): string {
  if (!Number.isSafeInteger(signedCents)) {
    throw new RangeError(`Saldo monetário inválido em centavos: ${String(signedCents)}`);
  }
  return brlFormatter.format(signedCents / 100);
}

/**
 * Parse a BRL text input (e.g. "R$ 1.250,50", "150,5", "200") into `Cents` using string math.
 * Returns `null` when empty, negative, malformed, or having more than 2 decimal digits.
 */
export function parseBRLToCents(raw: string): Cents | null {
  const cleaned = raw.replace(/R\$/gi, "").replace(/\s+/g, "").trim();
  if (!cleaned || cleaned.startsWith("-")) {
    return null;
  }

  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    // Expect pt-BR thousands dot + decimal comma: 1.234,56
    if (cleaned.lastIndexOf(",") < cleaned.lastIndexOf(".")) {
      return null;
    }
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    // Reject multiple commas
    if (cleaned.indexOf(",") !== cleaned.lastIndexOf(",")) {
      return null;
    }
    normalized = cleaned.replace(",", ".");
  } else if (hasDot) {
    // Multiple dots denote thousands separators without decimal
    const parts = cleaned.split(".");
    if (parts.length > 2) {
      if (parts.slice(1).some((p) => p.length !== 3)) {
        return null;
      }
      normalized = parts.join("");
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [wholePart, fracPart = ""] = normalized.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  const total = Number(wholePart) * 100 + Number(paddedFrac);

  if (!isValidCents(total)) {
    return null;
  }
  return total;
}

/** Safely add two `Cents` values. */
export function addCents(a: Cents, b: Cents): Cents {
  return toCents(a + b);
}

/** Safely subtract `b` from `a`; throws if result would be negative. */
export function subtractCents(a: Cents, b: Cents): Cents {
  return toCents(a - b);
}
