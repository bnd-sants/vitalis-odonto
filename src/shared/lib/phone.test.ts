import { describe, expect, it } from "vitest";
import {
  formatPhoneBR,
  getOperationalPhone,
  isValidE164,
  normalizePhoneToE164,
} from "@/shared/lib/phone";

describe("phone helpers", () => {
  it("normaliza telefones brasileiros para E.164", () => {
    expect(normalizePhoneToE164("(91) 98765-4321")).toBe("+5591987654321");
    expect(normalizePhoneToE164("1133334444")).toBe("+551133334444");
    expect(normalizePhoneToE164("5511987654321")).toBe("+5511987654321");
    expect(normalizePhoneToE164("+55 11 98765-4321")).toBe("+5511987654321");
  });

  it("rejeita telefones inválidos", () => {
    expect(normalizePhoneToE164("")).toBeNull();
    expect(normalizePhoneToE164("12345")).toBeNull();
    expect(normalizePhoneToE164("00987654321")).toBeNull();
    expect(isValidE164("+5501987654321")).toBe(false);
    expect(isValidE164("91987654321")).toBe(false);
  });

  it("formata telefone E.164 brasileiro para exibição", () => {
    expect(formatPhoneBR("+5591987654321")).toBe("(91) 98765-4321");
    expect(formatPhoneBR("+551133334444")).toBe("(11) 3333-4444");
  });

  it("retorna o telefone do responsável quando presente (menor/incapaz)", () => {
    expect(
      getOperationalPhone({
        birth_date: "2016-05-10",
        phone_e164: "+5591900000001",
        guardian: {
          full_name: "Fernanda Matos",
          relationship: "Mãe",
          phone_e164: "+5591900000002",
        },
      }),
    ).toBe("+5591900000002");

    expect(
      getOperationalPhone({
        birth_date: "1990-01-10",
        phone_e164: "+5591900000009",
      }),
    ).toBe("+5591900000009");
  });
});
