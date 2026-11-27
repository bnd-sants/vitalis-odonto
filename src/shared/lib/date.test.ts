import { describe, expect, it } from "vitest";
import {
  addMonthsToLocalDate,
  calculateAgeYears,
  formatLocalDateBR,
  isoToLocalDate,
  isMinor,
  isValidLocalDate,
} from "@/shared/lib/date";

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

  it("converte ISO UTC para data local em America/Sao_Paulo sem erro de virada de dia", () => {
    // 2026-11-23T01:30:00Z = 2026-11-22 22:30 BRT (America/Sao_Paulo, UTC-3)
    expect(isoToLocalDate("2026-11-23T01:30:00.000Z")).toBe("2026-11-22");
    expect(isoToLocalDate("2026-11-23T04:00:00.000Z")).toBe("2026-11-23");
    expect(() => isoToLocalDate("not-an-iso")).toThrow(RangeError);
    expect(addMonthsToLocalDate("2026-01-31", 1)).toBe("2026-02-28");
  });
});
