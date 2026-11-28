import { describe, expect, it } from "vitest";
import type { Appointment, Patient } from "@/shared/types/domain";
import {
  buildBirthdayWhatsAppUrl,
  buildRecallWhatsAppUrl,
  buildSchedulePrefillUrl,
  selectMonthlyBirthdays,
  selectPendingRecalls,
} from "@/features/patients/lib/patient-retention";

const BASE_PATIENT: Patient = {
  id: "pat-1",
  clinic_id: "clinic-1",
  created_by: "rec-1",
  full_name: "Mariana Figueiredo Nunes",
  birth_date: "1991-11-28",
  phone_e164: "+5591988881111",
  active: true,
  created_at: "2025-01-10T12:00:00.000Z",
  updated_at: "2025-01-10T12:00:00.000Z",
};

function makePatient(overrides: Partial<Patient>): Patient {
  return {
    ...BASE_PATIENT,
    ...overrides,
  };
}

function makeAppointment(overrides: Partial<Appointment>): Appointment {
  return {
    id: "apt-1",
    clinic_id: "clinic-1",
    created_by: "rec-1",
    patient_id: "pat-1",
    dentist_id: "dent-1",
    chair_id: "chair-1",
    starts_at: "2026-05-10T14:00:00.000Z",
    ends_at: "2026-05-10T14:45:00.000Z",
    status: "concluido",
    created_at: "2026-05-01T12:00:00.000Z",
    updated_at: "2026-05-10T15:00:00.000Z",
    ...overrides,
  };
}

describe("patient-retention (aniversariantes, retornos e links WhatsApp)", () => {
  describe("selectMonthlyBirthdays", () => {
    it("seleciona apenas pacientes ativos do mês corrente ordenados por dia com flag isToday", () => {
      const patients: Patient[] = [
        makePatient({ id: "p-today", full_name: "Mariana Hoje", birth_date: "1991-11-28" }),
        makePatient({ id: "p-early", full_name: "Bruno Início", birth_date: "1985-11-05" }),
        makePatient({ id: "p-same-day-b", full_name: "Zélia Dia 5", birth_date: "1990-11-05" }),
        makePatient({
          id: "p-other-month",
          full_name: "Carlos Dezembro",
          birth_date: "1988-12-01",
        }),
        makePatient({
          id: "p-inactive",
          full_name: "Inativo Novembro",
          birth_date: "1980-11-28",
          active: false,
        }),
      ];

      const result = selectMonthlyBirthdays(patients, "2026-11-28");

      expect(result.map((item) => item.patient.id)).toEqual(["p-early", "p-same-day-b", "p-today"]);
      expect(result[0]).toMatchObject({ day: 5, month: 11, ageTurning: 41, isToday: false });
      expect(result[2]).toMatchObject({ day: 28, month: 11, ageTurning: 35, isToday: true });
    });
  });

  describe("selectPendingRecalls", () => {
    it("identifica retornos por next_recall_date vencido e por última consulta concluída >= 6 meses", () => {
      const patients: Patient[] = [
        makePatient({
          id: "p-recall-due",
          full_name: "Ana Retorno Programado",
          next_recall_date: "2026-11-20",
        }),
        makePatient({
          id: "p-recall-today",
          full_name: "Beatriz Retorno Hoje",
          next_recall_date: "2026-11-28",
        }),
        makePatient({
          id: "p-recall-future",
          full_name: "Caio Retorno Futuro",
          next_recall_date: "2026-12-15",
        }),
        makePatient({
          id: "p-6m-exact",
          full_name: "Daniel Seis Meses",
        }),
        makePatient({
          id: "p-recent-visit",
          full_name: "Elena Recente",
        }),
        makePatient({
          id: "p-inactive",
          full_name: "Fábio Inativo",
          next_recall_date: "2026-01-01",
          active: false,
        }),
      ];

      const appointments: Appointment[] = [
        makeAppointment({
          id: "a-6m",
          patient_id: "p-6m-exact",
          starts_at: "2026-05-28T13:00:00.000Z", // exatos 6 meses antes de 2026-11-28
          status: "concluido",
        }),
        makeAppointment({
          id: "a-recent",
          patient_id: "p-recent-visit",
          starts_at: "2026-05-29T13:00:00.000Z", // 5 meses e 30 dias antes
          status: "concluido",
        }),
      ];

      const result = selectPendingRecalls(patients, appointments, "2026-11-28", 6);

      expect(result.map((item) => item.patient.id)).toEqual([
        "p-recall-due",
        "p-recall-today",
        "p-6m-exact",
      ]);
      expect(result[0]?.reason).toBe("scheduled_recall");
      expect(result[2]?.reason).toBe("inactive_since_last_visit");
      expect(result[2]?.lastCompletedDate).toBe("2026-05-28");
    });

    it("remove da fila quem já possui nova consulta ocupante >= hoje e mantém quem só tem cancelado/faltou", () => {
      const patients: Patient[] = [
        makePatient({
          id: "p-already-booked",
          full_name: "Gabriel Agendado",
          next_recall_date: "2026-11-01",
        }),
        makePatient({
          id: "p-cancelled-future",
          full_name: "Helena Cancelada",
        }),
        makePatient({
          id: "p-other-clinic-appt",
          full_name: "Igor Isolamento",
          next_recall_date: "2026-11-01",
        }),
      ];

      const appointments: Appointment[] = [
        makeAppointment({
          id: "a-old-1",
          patient_id: "p-already-booked",
          starts_at: "2026-01-10T14:00:00.000Z",
          status: "concluido",
        }),
        makeAppointment({
          id: "a-future-occupying",
          patient_id: "p-already-booked",
          starts_at: "2026-11-28T16:00:00.000Z",
          status: "confirmado",
        }),
        makeAppointment({
          id: "a-old-2",
          patient_id: "p-cancelled-future",
          starts_at: "2026-03-01T14:00:00.000Z",
          status: "concluido",
        }),
        makeAppointment({
          id: "a-future-cancelled",
          patient_id: "p-cancelled-future",
          starts_at: "2026-12-05T14:00:00.000Z",
          status: "cancelado",
        }),
        // Consulta futura de OUTRA clínica não deve esconder retorno da clinic-1
        makeAppointment({
          id: "a-other-tenant",
          clinic_id: "clinic-other",
          patient_id: "p-other-clinic-appt",
          starts_at: "2026-12-10T14:00:00.000Z",
          status: "agendado",
        }),
      ];

      const result = selectPendingRecalls(patients, appointments, "2026-11-28", 6);
      expect(result.map((item) => item.patient.id)).toEqual([
        "p-cancelled-future",
        "p-other-clinic-appt",
      ]);
    });
  });

  describe("WhatsApp URLs e pré-preenchimento de agenda", () => {
    it("direciona ao telefone do responsável para menor e nunca expõe dados clínicos ou notas", () => {
      const minorPatient = makePatient({
        full_name: "Pedro Henrique Matos",
        birth_date: "2016-11-28",
        phone_e164: "+5591911112222",
        guardian: {
          full_name: "Fernanda Matos",
          relationship: "Mãe",
          phone_e164: "+5591999990000",
        },
        tags: ["ortodontia", "pendencia_financeira"],
        quick_notes: "Alergia a dipirona e restauração dente 26",
      });

      const birthdayUrl = buildBirthdayWhatsAppUrl(minorPatient, "Vitalis Odonto");
      const recallUrl = buildRecallWhatsAppUrl(minorPatient, "Vitalis Odonto");

      expect(birthdayUrl.startsWith("https://wa.me/5591999990000?text=")).toBe(true);
      expect(recallUrl.startsWith("https://wa.me/5591999990000?text=")).toBe(true);

      const decodedBirthday = decodeURIComponent(birthdayUrl.split("?text=")[1] ?? "");
      const decodedRecall = decodeURIComponent(recallUrl.split("?text=")[1] ?? "");

      expect(decodedBirthday).toContain("Fernanda Matos");
      expect(decodedBirthday).toContain("Pedro");
      expect(decodedBirthday).toContain("Vitalis Odonto");
      expect(decodedBirthday.toLowerCase()).not.toContain("dipirona");
      expect(decodedBirthday.toLowerCase()).not.toContain("dente");
      expect(decodedBirthday.toLowerCase()).not.toContain("pendencia");

      expect(decodedRecall).toContain("Fernanda Matos");
      expect(decodedRecall).toContain("revisão periódica");
      expect(decodedRecall.toLowerCase()).not.toContain("dipirona");
      expect(decodedRecall.toLowerCase()).not.toContain("restauração");
    });

    it("usa o telefone do próprio paciente adulto quando não há responsável", () => {
      const adult = makePatient({
        full_name: "Mariana Figueiredo Nunes",
        phone_e164: "+5591987654321",
        guardian: undefined,
      });

      const url = buildRecallWhatsAppUrl(adult, "Vitalis Odonto");
      expect(url.startsWith("https://wa.me/5591987654321?text=")).toBe(true);
      const decoded = decodeURIComponent(url.split("?text=")[1] ?? "");
      expect(decoded).toContain("Olá, Mariana!");
    });

    it("monta URL padronizada de pré-preenchimento para /agenda", () => {
      const url = buildSchedulePrefillUrl({
        patientId: "pat-1",
        dentistId: "dent-1",
        duration: 45,
        reason: "Restauração — Dente 26",
      });

      expect(url).toBe(
        `/agenda?novo=1&patientId=pat-1&dentistId=dent-1&duration=45&reason=${encodeURIComponent("Restauração — Dente 26")}`,
      );
    });
  });
});
