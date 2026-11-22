import { describe, expect, it } from "vitest";
import { localDateTimeToUtcIso } from "@/features/schedule/lib/schedule-time";
import {
  buildWhatsAppConfirmationUrl,
  resolveWhatsAppRecipient,
} from "@/features/schedule/lib/whatsapp";

describe("WhatsApp manual confirmation URL & recipient (AG-07 / AG-08)", () => {
  const startsAt = localDateTimeToUtcIso("2026-11-25", "14:30");

  it("usa o telefone e primeiro nome do paciente para adulto capaz", () => {
    const patient = {
      full_name: "Mariana Figueiredo Nunes",
      birth_date: "1991-04-18",
      phone_e164: "+5591900000001",
    };

    const recipient = resolveWhatsAppRecipient(patient);
    expect(recipient.isGuardian).toBe(false);
    expect(recipient.phoneE164).toBe("+5591900000001");
    expect(recipient.digits).toBe("5591900000001");

    const { url, message } = buildWhatsAppConfirmationUrl({
      patient,
      clinicName: "Vitalis Odonto",
      dentistName: "Dra. Camila Rocha",
      startsAt,
    });

    expect(message).toBe(
      "Olá, Mariana. Sua consulta na Vitalis Odonto está agendada para 25/11/2026 às 14:30, com Dra. Camila Rocha. Responda SIM para confirmar.",
    );
    expect(url).toBe(`https://wa.me/5591900000001?text=${encodeURIComponent(message)}`);
  });

  it("usa o telefone e saudação do responsável para menor ou paciente com responsável", () => {
    const minorPatient = {
      full_name: "Pedro Henrique Matos",
      birth_date: "2016-09-23",
      phone_e164: "+5591900000002",
      guardian: {
        full_name: "Fernanda Matos",
        relationship: "Mãe",
        phone_e164: "+5591900000003",
      },
    };

    const recipient = resolveWhatsAppRecipient(minorPatient);
    expect(recipient.isGuardian).toBe(true);
    expect(recipient.phoneE164).toBe("+5591900000003");
    expect(recipient.digits).toBe("5591900000003");

    const { url, message } = buildWhatsAppConfirmationUrl({
      patient: minorPatient,
      clinicName: "Vitalis Odonto",
      dentistName: "Dr. Lucas Mendes",
      startsAt,
    });

    expect(message.startsWith("Olá, Fernanda Matos. A consulta de Pedro Henrique Matos")).toBe(
      true,
    );
    expect(message).toBe(
      "Olá, Fernanda Matos. A consulta de Pedro Henrique Matos na Vitalis Odonto está agendada para 25/11/2026 às 14:30, com Dr. Lucas Mendes. Responda SIM para confirmar.",
    );
    expect(url).toBe(`https://wa.me/5591900000003?text=${encodeURIComponent(message)}`);
  });

  it("codifica texto com encodeURIComponent e nunca inclui dados clínicos na URL", () => {
    const { url, message } = buildWhatsAppConfirmationUrl({
      patient: {
        full_name: "Carlos Eduardo Tavares",
        birth_date: "1978-11-02",
        phone_e164: "+5591900000004",
      },
      clinicName: "Clínica Centro",
      dentistName: "Dra. Camila Rocha",
      startsAt,
    });

    expect(url.startsWith("https://wa.me/5591900000004?text=")).toBe(true);
    const decoded = decodeURIComponent(url.split("?text=")[1] ?? "");
    expect(decoded).toBe(message);
    expect(decoded).not.toMatch(/cari|canal|alerg|anamnese|endodont|dente/i);
  });
});
