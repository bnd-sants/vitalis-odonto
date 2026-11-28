import { describe, expect, it } from "vitest";
import { isValidCPF, patientInputSchema, toothFdiSchema } from "@/shared/lib/validation";

describe("validation schemas (paciente e responsável)", () => {
  it("valida CPF pelos dígitos verificadores", () => {
    expect(isValidCPF("529.982.247-25")).toBe(true);
    expect(isValidCPF("111.111.111-11")).toBe(false);
    expect(isValidCPF("52998224720")).toBe(false);
  });

  it("exige responsável para paciente menor de 18 anos", () => {
    const result = patientInputSchema.safeParse({
      full_name: "Lucas Silva",
      birth_date: "2015-03-10",
      phone_e164: "(91) 98765-4321",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path[0] === "guardian")).toBe(true);
    }
  });

  it("aceita menor de 18 anos quando responsável válido é informado", () => {
    const result = patientInputSchema.safeParse({
      full_name: "Lucas Silva",
      birth_date: "2015-03-10",
      phone_e164: "(91) 98765-4321",
      guardian: {
        full_name: "Patrícia Silva",
        relationship: "Mãe",
        phone_e164: "91999998888",
        cpf: "111.444.777-35",
      },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.phone_e164).toBe("+5591987654321");
      expect(result.data.guardian?.phone_e164).toBe("+5591999998888");
      expect(result.data.guardian?.cpf).toBe("11144477735");
    }
  });

  it("permite adulto capaz sem responsável e exige responsável quando marcado incapaz", () => {
    const capableAdult = patientInputSchema.safeParse({
      full_name: "Mariana Nunes",
      birth_date: "1991-04-18",
      phone_e164: "91987654321",
      requires_guardian: false,
    });
    expect(capableAdult.success).toBe(true);
    if (capableAdult.success) {
      expect(capableAdult.data.guardian).toBeUndefined();
    }

    const incapableAdultWithoutGuardian = patientInputSchema.safeParse({
      full_name: "João Oliveira",
      birth_date: "1980-01-15",
      phone_e164: "91987654321",
      requires_guardian: true,
    });
    expect(incapableAdultWithoutGuardian.success).toBe(false);
  });

  it("rejeita data de nascimento futura e FDI inválido via schema", () => {
    const futureBirth = patientInputSchema.safeParse({
      full_name: "Paciente Futuro",
      birth_date: "2099-01-01",
      phone_e164: "91987654321",
    });
    expect(futureBirth.success).toBe(false);
    expect(toothFdiSchema.safeParse("16").success).toBe(true);
    expect(toothFdiSchema.safeParse("56").success).toBe(false);
  });

  it("valida campos opcionais de etiquetas, notas rápidas, origem e próximo retorno com retrocompatibilidade", () => {
    const minimal = patientInputSchema.safeParse({
      full_name: "Carlos Eduardo",
      birth_date: "1988-05-10",
      phone_e164: "91987654321",
    });
    expect(minimal.success).toBe(true);
    if (minimal.success) {
      expect(minimal.data.tags).toBeUndefined();
      expect(minimal.data.quick_notes).toBeUndefined();
      expect(minimal.data.referral_source).toBeUndefined();
      expect(minimal.data.next_recall_date).toBeUndefined();
    }

    const enriched = patientInputSchema.safeParse({
      full_name: "Fernanda Costa",
      birth_date: "1992-07-15",
      phone_e164: "(91) 98765-1111",
      tags: ["ortodontia", "prioridade", "ortodontia"],
      quick_notes: "  Prefere horários pela manhã.  ",
      referral_source: "  Indicação  ",
      next_recall_date: "2027-01-20",
    });
    expect(enriched.success).toBe(true);
    if (enriched.success) {
      expect(enriched.data.tags).toEqual(["ortodontia", "prioridade"]);
      expect(enriched.data.quick_notes).toBe("Prefere horários pela manhã.");
      expect(enriched.data.referral_source).toBe("Indicação");
      expect(enriched.data.next_recall_date).toBe("2027-01-20");
    }

    const invalidDate = patientInputSchema.safeParse({
      full_name: "Fernanda Costa",
      birth_date: "1992-07-15",
      phone_e164: "91987651111",
      next_recall_date: "2026-02-30",
    });
    expect(invalidDate.success).toBe(false);

    const invalidTag = patientInputSchema.safeParse({
      full_name: "Fernanda Costa",
      birth_date: "1992-07-15",
      phone_e164: "91987651111",
      tags: ["alergia_grave" as never],
    });
    expect(invalidTag.success).toBe(false);

    const tooLongNotes = patientInputSchema.safeParse({
      full_name: "Fernanda Costa",
      birth_date: "1992-07-15",
      phone_e164: "91987651111",
      quick_notes: "a".repeat(1001),
    });
    expect(tooLongNotes.success).toBe(false);
  });
});
