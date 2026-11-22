import { describe, expect, it } from "vitest";
import { isToothFDI, type ToothFDI } from "@/shared/types/domain";
import {
  assertToothFDI,
  getDefaultDentitionForAge,
  getToothMetadata,
  resolveFaceLabel,
} from "@/features/odontogram/lib/fdi";

describe("FDI codes and P/L/O/I face resolution", () => {
  it("valida códigos válidos (16, 55, 11, 48, 85) e rejeita inexistentes (56, 86, 19)", () => {
    expect(isToothFDI("16")).toBe(true);
    expect(isToothFDI("55")).toBe(true);
    expect(isToothFDI("11")).toBe(true);
    expect(isToothFDI("48")).toBe(true);
    expect(isToothFDI("85")).toBe(true);

    expect(isToothFDI("56")).toBe(false);
    expect(isToothFDI("86")).toBe(false);
    expect(isToothFDI("19")).toBe(false);
    expect(isToothFDI("29")).toBe(false);
    expect(isToothFDI("00")).toBe(false);

    expect(assertToothFDI("16")).toBe("16");
    expect(assertToothFDI("55")).toBe("55");
    expect(() => assertToothFDI("56")).toThrow(RangeError);
    expect(() => assertToothFDI("86")).toThrow(RangeError);
    expect(() => assertToothFDI("19")).toThrow(RangeError);
  });

  it("resolve P (Palatina) nos quadrantes superiores e L (Lingual) nos inferiores", () => {
    expect(resolveFaceLabel("16" as ToothFDI, "L/P")).toEqual({ code: "P", fullName: "Palatina" });
    expect(resolveFaceLabel("21" as ToothFDI, "L/P")).toEqual({ code: "P", fullName: "Palatina" });
    expect(resolveFaceLabel("55" as ToothFDI, "L/P")).toEqual({ code: "P", fullName: "Palatina" });
    expect(resolveFaceLabel("63" as ToothFDI, "L/P")).toEqual({ code: "P", fullName: "Palatina" });

    expect(resolveFaceLabel("36" as ToothFDI, "L/P")).toEqual({ code: "L", fullName: "Lingual" });
    expect(resolveFaceLabel("41" as ToothFDI, "L/P")).toEqual({ code: "L", fullName: "Lingual" });
    expect(resolveFaceLabel("75" as ToothFDI, "L/P")).toEqual({ code: "L", fullName: "Lingual" });
    expect(resolveFaceLabel("82" as ToothFDI, "L/P")).toEqual({ code: "L", fullName: "Lingual" });
  });

  it("resolve I (Incisal) em anteriores (1–3) e O (Oclusal) em posteriores (4–8)", () => {
    expect(resolveFaceLabel("11" as ToothFDI, "O/I")).toEqual({ code: "I", fullName: "Incisal" });
    expect(resolveFaceLabel("23" as ToothFDI, "O/I")).toEqual({ code: "I", fullName: "Incisal" });
    expect(resolveFaceLabel("52" as ToothFDI, "O/I")).toEqual({ code: "I", fullName: "Incisal" });

    expect(resolveFaceLabel("14" as ToothFDI, "O/I")).toEqual({ code: "O", fullName: "Oclusal" });
    expect(resolveFaceLabel("16" as ToothFDI, "O/I")).toEqual({ code: "O", fullName: "Oclusal" });
    expect(resolveFaceLabel("55" as ToothFDI, "O/I")).toEqual({ code: "O", fullName: "Oclusal" });
  });

  it("deriva metadados anatômicos e dentição sugerida por idade", () => {
    expect(getToothMetadata("16" as ToothFDI)).toMatchObject({
      dentition: "permanente",
      arch: "superior",
      side: "direito",
      isAnterior: false,
    });
    expect(getToothMetadata("55" as ToothFDI)).toMatchObject({
      dentition: "decidua",
      arch: "superior",
      side: "direito",
      isAnterior: false,
    });
    expect(getDefaultDentitionForAge(4)).toBe("decidua");
    expect(getDefaultDentitionForAge(8)).toBe("mista");
    expect(getDefaultDentitionForAge(25)).toBe("permanente");
  });
});
