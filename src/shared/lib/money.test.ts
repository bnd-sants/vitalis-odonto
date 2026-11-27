import { describe, expect, it } from "vitest";
import {
  addCents,
  formatCentsToBRL,
  formatSignedCentsToBRL,
  isValidCents,
  parseBRLToCents,
  subtractCents,
  toCents,
} from "@/shared/lib/money";

describe("money helpers (Cents)", () => {
  it("valida inteiros seguros não negativos", () => {
    expect(isValidCents(0)).toBe(true);
    expect(isValidCents(15050)).toBe(true);
    expect(isValidCents(-1)).toBe(false);
    expect(isValidCents(10.5)).toBe(false);
    expect(isValidCents(Number.NaN)).toBe(false);
    expect(isValidCents(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isValidCents(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });

  it("rejeita floats e negativos em toCents", () => {
    expect(() => toCents(-5)).toThrow(RangeError);
    expect(() => toCents(12.34)).toThrow(RangeError);
    expect(toCents(25000)).toBe(25000);
  });

  it("converte strings BRL em centavos sem erro de ponto flutuante", () => {
    expect(parseBRLToCents("R$ 1.234,56")).toBe(123456);
    expect(parseBRLToCents("150,5")).toBe(15050);
    expect(parseBRLToCents("200")).toBe(20000);
    expect(parseBRLToCents("19.99")).toBe(1999);
    expect(parseBRLToCents("0,00")).toBe(0);
    expect(parseBRLToCents("-10,00")).toBeNull();
    expect(parseBRLToCents("10,123")).toBeNull();
    expect(parseBRLToCents("")).toBeNull();
    expect(parseBRLToCents("abc")).toBeNull();
  });

  it("formata e opera centavos com segurança", () => {
    const a = toCents(15050);
    const b = toCents(4950);
    expect(addCents(a, b)).toBe(20000);
    expect(subtractCents(a, b)).toBe(10100);
    expect(() => subtractCents(b, a)).toThrow(RangeError);
    expect(formatCentsToBRL(a)).toMatch(/R\$\s*150,50/);
    expect(formatSignedCentsToBRL(-5525)).toMatch(/-R\$\s*55,25/);
    expect(formatSignedCentsToBRL(0)).toMatch(/R\$\s*0,00/);
    expect(() => formatSignedCentsToBRL(10.5)).toThrow(RangeError);
  });
});
