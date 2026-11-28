import type { PatientTagCode } from "@/shared/types/domain";

export interface PatientTagConfig {
  code: PatientTagCode;
  label: string;
  description: string;
  badgeClassName: string;
  dotClassName: string;
}

/**
 * Etiquetas operacionais da recepção e gestão de relacionamento.
 * Nunca duplicam alertas clínicos de saúde (que pertencem exclusivamente à anamnese).
 */
export const PATIENT_TAGS: Record<PatientTagCode, PatientTagConfig> = {
  ortodontia: {
    code: "ortodontia",
    label: "Ortodontia",
    description: "Acompanhamento recorrente de manutenção ortodôntica",
    badgeClassName: "bg-primary-50 text-primary-800 border-primary-100",
    dotClassName: "bg-primary",
  },
  prioridade: {
    code: "prioridade",
    label: "Prioridade",
    description: "Preferência de encaixe ou atendimento prioritário na recepção",
    badgeClassName: "bg-warning-50 text-warning-700 border-warning/30",
    dotClassName: "bg-warning",
  },
  atencao_especial: {
    code: "atencao_especial",
    label: "Atenção especial",
    description: "Cuidados operacionais de acolhimento (acessibilidade, horários ou recados)",
    badgeClassName: "bg-violet-50 text-violet-900 border-violet-200",
    dotClassName: "bg-violet-600",
  },
  retorno: {
    code: "retorno",
    label: "Retorno",
    description: "Paciente em ciclo ativo de retorno preventivo ou acompanhamento",
    badgeClassName: "bg-success-50 text-success-700 border-success/30",
    dotClassName: "bg-success",
  },
  pendencia_financeira: {
    code: "pendencia_financeira",
    label: "Pendência financeira",
    description: "Sinalização administrativa para conferência financeira na recepção",
    badgeClassName: "bg-destructive-50 text-destructive-700 border-destructive/30",
    dotClassName: "bg-destructive",
  },
  implante_protese: {
    code: "implante_protese",
    label: "Implante / Prótese",
    description: "Etapas laboratoriais ou controle de prótese/implante",
    badgeClassName: "bg-sky-50 text-sky-900 border-sky-200",
    dotClassName: "bg-sky-600",
  },
};

export const PATIENT_TAG_CODES: readonly PatientTagCode[] = [
  "ortodontia",
  "prioridade",
  "atencao_especial",
  "retorno",
  "pendencia_financeira",
  "implante_protese",
];

export const PATIENT_TAG_OPTIONS: readonly PatientTagConfig[] = PATIENT_TAG_CODES.map(
  (code) => PATIENT_TAGS[code],
);

export function getPatientTagConfig(code: PatientTagCode): PatientTagConfig {
  return PATIENT_TAGS[code];
}
