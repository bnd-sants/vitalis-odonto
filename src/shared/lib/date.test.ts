import { describe, expect, it } from "vitest";
import { calculateAgeYears, formatLocalDateBR, isMinor, isValidLocalDate } from "@/shared/lib/date";

describe("date helpers", () => {
  it("valida LocalDate considerando dias reais do calendário", () => {
    expect(isValidLocalDate("2024-02-29")).toBe(true);
    expect(isValidLocalDate("2025-02-29")).toBe(false);
    expect(isValidLocalDate("2026-04-31")).toBe(false);
    expect(isValidLocalDate("18/04/1991")).toBe(false);
  });

  it("calcula idade e menoridade na data local sem drift de fuso", () => {
    expect(calculateAgeYears("2008-05-10", "2026-05-09")).toBe(17);
    expect(isMinor("2008-05-10", "2026-05-09")).toBe(true);

    expect(calculateAgeYears("2008-05-10", "2026-05-10")).toBe(18);
    expect(isMinor("2008-05-10", "2026-05-10")).toBe(false);
  });

  it("formata YYYY-MM-DD para DD/MM/YYYY", () => {
    expect(formatLocalDateBR("1991-04-18")).toBe("18/04/1991");
  });
});
