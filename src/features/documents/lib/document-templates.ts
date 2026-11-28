import type { LocalDate, Patient, PrescriptionLineItem } from "@/shared/types/domain";
import { formatLocalDateBR, getTodayLocalDate } from "@/shared/lib/date";
import { formatCentsToBRL, toCents } from "@/shared/lib/money";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import type { TreatmentPlanWithDetails } from "@/features/treatment-plans";

export interface TemplateClinicInfo {
  name: string;
}

export interface TemplateProfessionalInfo {
  full_name: string;
  cro?: string;
}

export interface GeneratedDocumentTemplate {
  title: string;
  body: string;
}

export interface PrescriptionTemplateInput {
  clinic: TemplateClinicInfo;
  patient: Patient;
  professional: TemplateProfessionalInfo;
  items: readonly PrescriptionLineItem[];
  notes?: string;
  issueDate?: LocalDate;
}

export interface CertificateTemplateInput {
  clinic: TemplateClinicInfo;
  patient: Patient;
  professional: TemplateProfessionalInfo;
  days?: number;
  period?: string;
  cidCode?: string;
  cidAuthorized?: boolean;
  notes?: string;
  issueDate?: LocalDate;
}

export interface TcleTemplateInput {
  clinic: TemplateClinicInfo;
  patient: Patient;
  professional: TemplateProfessionalInfo;
  procedureSummary: string;
  risksAndCare?: string;
  issueDate?: LocalDate;
}

export interface ContractTemplateInput {
  clinic: TemplateClinicInfo;
  patient: Patient;
  professional: TemplateProfessionalInfo;
  planDetails: TreatmentPlanWithDetails;
  issueDate?: LocalDate;
}

function formatPatientIdentity(patient: Patient): string {
  const parts = [patient.full_name];
  if (patient.cpf) {
    parts.push(`CPF ${formatCPF(patient.cpf)}`);
  }
  return parts.join(", ");
}

function formatProfessionalLine(professional: TemplateProfessionalInfo): string {
  return professional.cro
    ? `${professional.full_name} (${professional.cro})`
    : professional.full_name;
}

export function buildPrescriptionDocument(
  input: PrescriptionTemplateInput,
): GeneratedDocumentTemplate {
  const dateStr = formatLocalDateBR(input.issueDate ?? getTodayLocalDate());
  const lines: string[] = [
    `RECEITUÁRIO ODONTOLÓGICO — ${input.clinic.name}`,
    `Data de emissão: ${dateStr}`,
    `Paciente: ${formatPatientIdentity(input.patient)}`,
  ];

  if (input.patient.guardian) {
    lines.push(
      `Responsável legal: ${input.patient.guardian.full_name} (${input.patient.guardian.relationship})`,
    );
  }

  lines.push("", "Prescrição:");

  input.items.forEach((item, index) => {
    const details = [
      `${index + 1}. ${item.medication.trim()}`,
      `Posologia: ${item.dosage.trim()}`,
      item.duration?.trim() ? `Duração: ${item.duration.trim()}` : null,
      item.instructions?.trim() ? `Orientações: ${item.instructions.trim()}` : null,
    ].filter((part): part is string => Boolean(part));
    lines.push(details.join(" | "));
  });

  if (input.notes?.trim()) {
    lines.push("", `Observações adicionais: ${input.notes.trim()}`);
  }

  lines.push(
    "",
    `Profissional prescritor: ${formatProfessionalLine(input.professional)}`,
    "Em caso de reação adversa ou persistência dos sintomas, entrar em contato com a clínica.",
  );

  return {
    title: `Receituário Odontológico — ${input.patient.full_name}`,
    body: lines.join("\n"),
  };
}

export function buildCertificateDocument(
  input: CertificateTemplateInput,
): GeneratedDocumentTemplate {
  const dateStr = formatLocalDateBR(input.issueDate ?? getTodayLocalDate());
  const durationClauses: string[] = [];

  if (typeof input.days === "number" && input.days >= 1) {
    durationClauses.push(
      input.days === 1
        ? "necessitando de afastamento de suas atividades por 1 (um) dia a contar desta data"
        : `necessitando de afastamento de suas atividades por ${input.days} dias a contar desta data`,
    );
  }
  if (input.period?.trim()) {
    durationClauses.push(`tendo comparecido em ${input.period.trim()}`);
  }

  const clauseText =
    durationClauses.length > 0
      ? `, ${durationClauses.join(", ")}`
      : ", para os devidos fins comprobatórios";

  const lines: string[] = [
    `ATESTADO ODONTOLÓGICO — ${input.clinic.name}`,
    `Data de emissão: ${dateStr}`,
    "",
    `Atesto, para os devidos fins, que o(a) paciente ${formatPatientIdentity(input.patient)} esteve sob cuidados odontológicos nesta clínica na data de ${dateStr}${clauseText}.`,
  ];

  if (input.cidAuthorized && input.cidCode?.trim()) {
    lines.push(
      "",
      `CID-10 informado mediante autorização expressa do paciente: ${input.cidCode.trim().toUpperCase()}`,
    );
  }

  if (input.notes?.trim()) {
    lines.push("", `Observações: ${input.notes.trim()}`);
  }

  lines.push("", `Responsável clínico: ${formatProfessionalLine(input.professional)}`);

  return {
    title: `Atestado Odontológico — ${input.patient.full_name}`,
    body: lines.join("\n"),
  };
}

export function buildTcleDocument(input: TcleTemplateInput): GeneratedDocumentTemplate {
  const dateStr = formatLocalDateBR(input.issueDate ?? getTodayLocalDate());
  const signerName = input.patient.guardian
    ? `${input.patient.guardian.full_name} (responsável legal de ${input.patient.full_name})`
    : input.patient.full_name;
  const signerCpf = input.patient.guardian?.cpf ?? input.patient.cpf;

  const lines: string[] = [
    `TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO (TCLE) — ${input.clinic.name}`,
    `Data: ${dateStr}`,
    "",
    `Eu, ${signerName}${signerCpf ? `, inscrito(a) no CPF sob o nº ${formatCPF(signerCpf)}` : ""}, declaro ter sido devidamente esclarecido(a) pelo(a) cirurgião(ã)-dentista ${formatProfessionalLine(input.professional)} sobre a natureza, indicação, etapas e objetivos do procedimento odontológico proposto:`,
    "",
    `Procedimento(s) proposto(s): ${input.procedureSummary.trim()}`,
  ];

  if (input.risksAndCare?.trim()) {
    lines.push("", `Riscos, alternativas e cuidados pós-operatórios: ${input.risksAndCare.trim()}`);
  } else {
    lines.push(
      "",
      "Riscos, alternativas e cuidados pós-operatórios: fui orientado(a) quanto a possíveis sensibilidades, edema, desconforto transitório, alternativas terapêuticas e necessidade de seguir rigorosamente as orientações pós-operatórias e retornos de controle.",
    );
  }

  lines.push(
    "",
    "Declaro que tive oportunidade de esclarecer todas as minhas dúvidas, forneci informações verídicas em minha anamnese e autorizo livremente a realização do tratamento acima descrito.",
  );

  return {
    title: `TCLE — ${input.procedureSummary.trim().slice(0, 70)}`,
    body: lines.join("\n"),
  };
}

export function buildContractDocument(input: ContractTemplateInput): GeneratedDocumentTemplate {
  const dateStr = formatLocalDateBR(input.issueDate ?? getTodayLocalDate());
  const { plan, items, transactions } = input.planDetails;
  const activeItems = items.filter((item) => item.status !== "cancelado");

  const contractorName = input.patient.guardian
    ? `${input.patient.guardian.full_name} (${input.patient.guardian.relationship}, responsável legal pelo paciente ${input.patient.full_name})`
    : input.patient.full_name;
  const contractorCpf = input.patient.guardian?.cpf ?? input.patient.cpf;
  const operationalPhone = formatPhoneBR(getOperationalPhone(input.patient));

  const lines: string[] = [
    `CONTRATO DE PRESTAÇÃO DE SERVIÇOS ODONTOLÓGICOS — ${input.clinic.name}`,
    `Data de emissão: ${dateStr}`,
    `Plano de referência: ${plan.title ? `${plan.title} (${plan.id})` : plan.id}`,
    "",
    `CONTRATADA: ${input.clinic.name}, sob responsabilidade técnica de ${formatProfessionalLine(input.professional)}.`,
    `CONTRATANTE: ${contractorName}${contractorCpf ? `, CPF ${formatCPF(contractorCpf)}` : ""}, telefone ${operationalPhone}.`,
    "",
    "CLÁUSULA 1 — OBJETO (PROCEDIMENTOS APROVADOS):",
  ];

  activeItems.forEach((item, index) => {
    const lineSubtotal = toCents(item.quantity * item.unit_price_cents);
    const toothInfo = item.tooth_fdi ? ` · Dente ${item.tooth_fdi}` : "";
    lines.push(
      `${index + 1}. ${item.procedure_name} (${item.procedure_code})${toothInfo} — Qtd.: ${item.quantity} × ${formatCentsToBRL(item.unit_price_cents)} = ${formatCentsToBRL(lineSubtotal)}`,
    );
  });

  lines.push(
    "",
    "CLÁUSULA 2 — INVESTIMENTO E CONDIÇÕES DE PAGAMENTO:",
    `Subtotal: ${formatCentsToBRL(plan.subtotal_cents)}`,
    `Desconto concedido: -${formatCentsToBRL(plan.discount_cents)}${plan.discount_reason ? ` (${plan.discount_reason})` : ""}`,
    `Valor total contratado: ${formatCentsToBRL(plan.total_cents)}`,
  );

  if (transactions.length > 0) {
    lines.push("", "Cronograma de parcelas:");
    transactions.forEach((tx) => {
      lines.push(
        `• Parcela ${tx.installment_no ?? "-"}/${tx.installment_count ?? transactions.length}: ${formatCentsToBRL(tx.amount_cents)} — Vencimento em ${formatLocalDateBR(tx.due_date)}`,
      );
    });
  }

  lines.push(
    "",
    "CLÁUSULA 3 — DISPOSIÇÕES GERAIS:",
    "1. A execução clínica dos procedimentos seguirá o planejamento aprovado e as condições biológicas do paciente.",
    "2. Remarcações devem ser comunicadas com antecedência mínima de 24 horas para preservação da agenda clínica.",
    "3. Eventuais procedimentos adicionais não previstos neste plano serão objeto de novo orçamento e aprovação expressa.",
    "",
    "E por estarem de pleno acordo, as partes assinam o presente instrumento.",
  );

  return {
    title: plan.title
      ? `Contrato Odontológico — ${plan.title}`
      : `Contrato Odontológico — ${input.patient.full_name}`,
    body: lines.join("\n"),
  };
}
