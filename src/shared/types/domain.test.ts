import { describe, expect, it } from "vitest";
import { isToothFDI } from "@/shared/types/domain";

describe("isToothFDI", () => {
  it("aceita códigos FDI permanentes válidos (quadrantes 1–4, dentes 1–8)", () => {
    const validPermanent = ["11", "16", "18", "21", "28", "31", "36", "38", "41", "48"];
    for (const code of validPermanent) {
      expect(isToothFDI(code)).toBe(true);
    }
  });

  it("aceita códigos FDI decíduos válidos (quadrantes 5–8, dentes 1–5)", () => {
    const validDeciduous = ["51", "55", "61", "65", "71", "75", "81", "85"];
    for (const code of validDeciduous) {
      expect(isToothFDI(code)).toBe(true);
    }
  });

  it("rejeita códigos FDI inexistentes ou malformados", () => {
    const invalid = [
      "00",
      "10",
      "19",
      "29",
      "39",
      "49",
      "50",
      "56",
      "66",
      "76",
      "86",
      "91",
      "1",
      "111",
      "",
      "1a",
    ];
    for (const code of invalid) {
      expect(isToothFDI(code)).toBe(false);
    }
  });
});
