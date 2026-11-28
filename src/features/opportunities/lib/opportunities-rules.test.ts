import { describe, expect, it } from "vitest";
import type { Appointment, Patient, TreatmentPlan } from "@/shared/types/domain";
import { toCents } from "@/shared/lib/money";
import {
  buildOpportunityWhatsAppUrl,
  deriveOpportunities,
  getOpportunityActionLink,
  summarizeOpportunities,
} from "@/features/opportunities/lib/opportunities-rules";

const CLINIC_ID = "clinic-1";
const TODAY = "2026-11-27" as const;

const ADULT_BUDGET_PATIENT: Patient = {
  id: "pat-budget",
  clinic_id: CLINIC_ID,
  created_by: "user-1",
  full_name: "Mariana Figueiredo Nunes",
  birth_date: "1991-04-18",
  phone_e164: "+5591988881001",
  quick_notes: "Alergia severa a penicilina",
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const MINOR_MISSED_PATIENT: Patient = {
  id: "pat-minor-missed",
  clinic_id: CLINIC_ID,
  created_by: "user-1",
  full_name: "Pedro Henrique Matos",
  birth_date: "2016-09-23",
  phone_e164: "+5591988881002",
  guardian: {
    full_name: "Fernanda Matos",
    relationship: "Mãe",
    phone_e164: "+5591999993003",
  },
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const RECALL_PATIENT: Patient = {
  id: "pat-recall",
  clinic_id: CLINIC_ID,
  created_by: "user-1",
  full_name: "Carlos Eduardo Tavares",
  birth_date: "1978-11-02",
  phone_e164: "+5591988881004",
  next_recall_date: "2026-11-10",
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const RESOLVED_PATIENT: Patient = {
  id: "pat-resolved",
  clinic_id: CLINIC_ID,
  created_by: "user-1",
  full_name: "Luciana Prado",
  birth_date: "1986-07-09",
  phone_e164: "+5591988881005",
  next_recall_date: "2026-11-01",
  active: true,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

const INACTIVE_PATIENT: Patient = {
  id: "pat-inactive",
  clinic_id: CLINIC_ID,
  created_by: "user-1",
  full_name: "Paciente Arquivado",
  birth_date: "1980-02-02",
  phone_e164: "+5591988881006",
  next_recall_date: "2026-10-01",
  active: false,
  created_at: "2026-01-10T12:00:00.000Z",
  updated_at: "2026-01-10T12:00:00.000Z",
};

describe("opportunities-rules", () => {
  it("derives all 3 opportunity categories and excludes already approved or rescheduled patients", () => {
    const plans: TreatmentPlan[] = [
      // Qualifies: draft created 10 days ago, no newer approved plan
      {
        id: "plan-stale-draft",
        clinic_id: CLINIC_ID,
        patient_id: ADULT_BUDGET_PATIENT.id,
        dentist_id: "dent-1",
        created_by: "dent-1",
        title: "Opção A — Prótese em Zircônia dente 16",
        status: "rascunho",
        subtotal_cents: toCents(180000),
        discount_cents: toCents(10000),
        total_cents: toCents(170000),
        created_at: "2026-11-17T14:00:00.000Z",
        updated_at: "2026-11-17T14:00:00.000Z",
      },
      // Excluded: fresh draft created only 1 day ago (< 3 days)
      {
        id: "plan-fresh-draft",
        clinic_id: CLINIC_ID,
        patient_id: RECALL_PATIENT.id,
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "rascunho",
        subtotal_cents: toCents(50000),
        discount_cents: toCents(0),
        total_cents: toCents(50000),
        created_at: "2026-11-26T14:00:00.000Z",
        updated_at: "2026-11-26T14:00:00.000Z",
      },
      // Excluded: resolved patient has a stale draft, BUT approved a newer plan afterwards
      {
        id: "plan-resolved-draft",
        clinic_id: CLINIC_ID,
        patient_id: RESOLVED_PATIENT.id,
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "rascunho",
        subtotal_cents: toCents(90000),
        discount_cents: toCents(0),
        total_cents: toCents(90000),
        created_at: "2026-11-10T14:00:00.000Z",
        updated_at: "2026-11-10T14:00:00.000Z",
      },
      {
        id: "plan-resolved-approved",
        clinic_id: CLINIC_ID,
        patient_id: RESOLVED_PATIENT.id,
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "aprovado",
        subtotal_cents: toCents(90000),
        discount_cents: toCents(0),
        total_cents: toCents(90000),
        approved_at: "2026-11-15T16:00:00.000Z",
        created_at: "2026-11-15T15:00:00.000Z",
        updated_at: "2026-11-15T16:00:00.000Z",
      },
    ];

    const appointments: Appointment[] = [
      // Qualifies: minor missed appointment without subsequent occupying appointment
      {
        id: "apt-minor-faltou",
        clinic_id: CLINIC_ID,
        created_by: "user-1",
        patient_id: MINOR_MISSED_PATIENT.id,
        dentist_id: "dent-2",
        chair_id: "chair-1",
        starts_at: "2026-11-20T13:00:00.000Z",
        ends_at: "2026-11-20T13:30:00.000Z",
        status: "faltou",
        reason: "Tratamento de cárie profunda no dente 75",
        notes: "Paciente ansioso",
        created_at: "2026-11-10T12:00:00.000Z",
        updated_at: "2026-11-20T14:00:00.000Z",
      },
      // Excluded: resolved patient cancelled earlier, but has a subsequent scheduled appointment
      {
        id: "apt-resolved-cancelado",
        clinic_id: CLINIC_ID,
        created_by: "user-1",
        patient_id: RESOLVED_PATIENT.id,
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: "2026-11-18T13:00:00.000Z",
        ends_at: "2026-11-18T13:30:00.000Z",
        status: "cancelado",
        created_at: "2026-11-10T12:00:00.000Z",
        updated_at: "2026-11-17T12:00:00.000Z",
      },
      {
        id: "apt-resolved-remarcado",
        clinic_id: CLINIC_ID,
        created_by: "user-1",
        patient_id: RESOLVED_PATIENT.id,
        dentist_id: "dent-1",
        chair_id: "chair-1",
        starts_at: "2026-12-03T13:00:00.000Z",
        ends_at: "2026-12-03T13:30:00.000Z",
        status: "confirmado",
        created_at: "2026-11-19T12:00:00.000Z",
        updated_at: "2026-11-19T12:00:00.000Z",
      },
    ];

    const opportunities = deriveOpportunities({
      patients: [
        ADULT_BUDGET_PATIENT,
        MINOR_MISSED_PATIENT,
        RECALL_PATIENT,
        RESOLVED_PATIENT,
        INACTIVE_PATIENT,
      ],
      appointments,
      plans,
      todayLocalDate: TODAY,
      staleDraftDays: 3,
    });

    expect(opportunities).toHaveLength(3);
    expect(opportunities.map((o) => o.type).sort()).toEqual([
      "consulta_sem_remarcacao",
      "orcamento_aberto",
      "retorno_vencido",
    ]);

    const summary = summarizeOpportunities(opportunities);
    expect(summary).toEqual({
      total: 3,
      orcamento_aberto: 1,
      consulta_sem_remarcacao: 1,
      retorno_vencido: 1,
      openBudgetTotalCents: 170000,
    });

    // Respects configurable staleDraftDays threshold (15 days excludes 10-day-old draft)
    const stricterOpportunities = deriveOpportunities({
      patients: [ADULT_BUDGET_PATIENT, MINOR_MISSED_PATIENT, RECALL_PATIENT],
      appointments,
      plans,
      todayLocalDate: TODAY,
      staleDraftDays: 15,
    });
    expect(stricterOpportunities.some((o) => o.type === "orcamento_aberto")).toBe(false);
  });

  it("keeps a newer stale draft even when the patient had an older approved plan", () => {
    const plans: TreatmentPlan[] = [
      {
        id: "plan-old-approved",
        clinic_id: CLINIC_ID,
        patient_id: ADULT_BUDGET_PATIENT.id,
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "concluido",
        subtotal_cents: toCents(60000),
        discount_cents: toCents(0),
        total_cents: toCents(60000),
        approved_at: "2026-03-01T12:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        updated_at: "2026-04-01T10:00:00.000Z",
      },
      {
        id: "plan-new-draft",
        clinic_id: CLINIC_ID,
        patient_id: ADULT_BUDGET_PATIENT.id,
        dentist_id: "dent-1",
        created_by: "dent-1",
        status: "rascunho",
        subtotal_cents: toCents(120000),
        discount_cents: toCents(0),
        total_cents: toCents(120000),
        created_at: "2026-11-20T12:00:00.000Z",
        updated_at: "2026-11-20T12:00:00.000Z",
      },
    ];

    const opportunities = deriveOpportunities({
      patients: [ADULT_BUDGET_PATIENT],
      appointments: [],
      plans,
      todayLocalDate: TODAY,
      staleDraftDays: 3,
    });

    expect(opportunities).toHaveLength(1);
    expect(opportunities[0].planId).toBe("plan-new-draft");
  });

  it("builds manual wa.me links targeting patient for adults and guardian for minors, strictly without clinical data", () => {
    const clinicName = "Vitalis Odonto Centro";

    // Adult — open budget
    const adultBudgetUrl = buildOpportunityWhatsAppUrl(
      { type: "orcamento_aberto" },
      ADULT_BUDGET_PATIENT,
      clinicName,
    );
    expect(adultBudgetUrl.startsWith("https://wa.me/5591988881001?text=")).toBe(true);
    const adultText = decodeURIComponent(adultBudgetUrl.split("?text=")[1]);
    expect(adultText).toContain("Mariana");
    expect(adultText).toContain(clinicName);
    expect(adultText.toLowerCase()).not.toContain("penicilina");
    expect(adultText.toLowerCase()).not.toContain("zircônia");
    expect(adultText.toLowerCase()).not.toContain("dente");
    expect(adultText.toLowerCase()).not.toContain("r$");

    // Minor — missed appointment (must target guardian's phone, NOT minor's phone)
    const minorMissedUrl = buildOpportunityWhatsAppUrl(
      { type: "consulta_sem_remarcacao" },
      MINOR_MISSED_PATIENT,
      clinicName,
    );
    expect(minorMissedUrl.startsWith("https://wa.me/5591999993003?text=")).toBe(true);
    const minorText = decodeURIComponent(minorMissedUrl.split("?text=")[1]);
    expect(minorText).toContain("Fernanda Matos");
    expect(minorText).toContain("Pedro");
    expect(minorText.toLowerCase()).not.toContain("cárie");
    expect(minorText.toLowerCase()).not.toContain("75");
    expect(minorText.toLowerCase()).not.toContain("ansioso");

    // Adult — overdue recall
    const recallUrl = buildOpportunityWhatsAppUrl(
      { type: "retorno_vencido" },
      RECALL_PATIENT,
      clinicName,
    );
    expect(recallUrl.startsWith("https://wa.me/5591988881004?text=")).toBe(true);
    const recallText = decodeURIComponent(recallUrl.split("?text=")[1]);
    expect(recallText).toContain("Carlos");
    expect(recallText).toContain("revisão periódica");
  });

  it("builds contextual action links for budgets and rescheduling", () => {
    const budgetLink = getOpportunityActionLink({
      id: "budget:plan-1",
      type: "orcamento_aberto",
      clinicId: CLINIC_ID,
      patient: ADULT_BUDGET_PATIENT,
      referenceDate: "2026-11-17",
      daysPending: 10,
      title: "Orçamento em aberto",
      summary: "Rascunho",
      planId: "plan-1",
    });
    expect(budgetLink).toEqual({
      label: "Abrir orçamento",
      to: "/pacientes/pat-budget/planos/plan-1",
    });

    const missedLink = getOpportunityActionLink({
      id: "missed:apt-1",
      type: "consulta_sem_remarcacao",
      clinicId: CLINIC_ID,
      patient: MINOR_MISSED_PATIENT,
      referenceDate: "2026-11-20",
      daysPending: 7,
      title: "Falta sem remarcação",
      summary: "Falta",
      dentistId: "dent-2",
    });
    expect(missedLink.label).toBe("Reagendar");
    expect(missedLink.to).toContain("/agenda?novo=1&patientId=pat-minor-missed");
    expect(missedLink.to).toContain("dentistId=dent-2");
    expect(missedLink.to).toContain("reason=");

    const recallLink = getOpportunityActionLink({
      id: "recall:pat-recall",
      type: "retorno_vencido",
      clinicId: CLINIC_ID,
      patient: RECALL_PATIENT,
      referenceDate: "2026-11-10",
      daysPending: 17,
      title: "Retorno periódico vencido",
      summary: "Retorno",
    });
    expect(recallLink.label).toBe("Reagendar");
    expect(recallLink.to).toContain("/agenda?novo=1&patientId=pat-recall");
    expect(recallLink.to).toContain("reason=Retorno%20peri%C3%B3dico");
  });
});
