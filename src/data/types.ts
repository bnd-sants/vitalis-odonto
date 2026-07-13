import type { EspecialidadeId } from "@/config/municipio";

export type NivelResponsavel = "anonimo" | "identificado" | "verificado";
export type Faixa = "crianca" | "adulto" | "idoso";
export type CanalTriagem = "online" | "movel" | "presencial";
export type StatusTriagem = "pendente" | "validada" | "urgencia" | "redirecionada";
export type Prioridade = "alta" | "media" | "baixa";

export interface Responsavel {
  id: string;
  nome: string;
  cpf?: string;
  telefone: string;
  email?: string;
  nivel: NivelResponsavel;
}

export interface Paciente {
  id: string;
  responsavelId: string;
  nome: string;
  faixa: Faixa;
  documento: string;
  sexo: "masculino" | "feminino";
  idade: string;
  cartaoSus?: string;
}

export interface EtapasTriagem {
  estadoAtual?: {
    consciencia: "alerta" | "sonolento" | "confuso" | "inconsciente";
    apetite: "normal" | "reduzido" | "ausente";
    hidratacao: "normal" | "leve" | "moderada" | "grave";
    comportamento: "normal" | "agitado" | "isolado" | "agressivo";
  };
  sintomas: string[];
  tempo?: { inicio: string; duracao: string };
  ambiente?: { ambiente: "casa" | "trabalho" | "outro"; contatoOutros: boolean; vacinado: boolean };
  observacoes?: string;
  anexos?: { nome: string; url: string }[];
  chipsIA?: string[];
}

export interface Triagem {
  id: string;
  protocolo: string;
  animal: { nome: string; especie: Faixa | "outro"; raca: string; sexo: "masculino" | "feminino"; idade: string };
  tutor: { nome: string; telefone: string };
  canal: CanalTriagem;
  etapas: EtapasTriagem;
  redFlags: string[];
  scores: Partial<Record<EspecialidadeId, number>>;
  sugestao: EspecialidadeId | "urgencia";
  prioridade: Prioridade;
  status: StatusTriagem;
  criadoEm: string;
  unidadeId?: string;
}

export interface ValidacaoDecisao {
  triagemId: string;
  medico: string;
  acao: "confirmar" | "redirecionar" | "urgencia";
  especialidadeFinal: EspecialidadeId | "urgencia";
  observacao?: string;
  concordanciaIA: boolean;
  decididoEm: string;
}

export type StatusAgendamento =
  | "pendente" | "confirmado" | "check-in" | "em-atendimento"
  | "concluido" | "cancelado" | "falta";

export interface Agendamento {
  id: string;
  protocolo: string;
  especialidadeId: string;
  especialidadeNome: string;
  dataISO: string;
  horario: string;
  criadoEm: string;
  status?: StatusAgendamento;
  profissionalId?: string;
  profissionalNome?: string;
  unidadeId?: string;
  tutorNome?: string;
  animalNome?: string;
  duracaoMin?: number;
  observacoes?: string;
}

export type Papel = "paciente" | "recepcao" | "medico";

export type RascunhoTriagem = EtapasTriagem & {
  animal?: Triagem["animal"];
  tutor?: Triagem["tutor"];
};

export interface RegistroAnamnese { id: string; pacienteId: string; criadoEm: string; conteudo: Record<string, unknown>; }
export interface RegistroExameFisico { id: string; pacienteId: string; criadoEm: string; conteudo: Record<string, unknown>; }
export interface RegistroDiagnostico { id: string; pacienteId: string; criadoEm: string; conteudo: Record<string, unknown>; }
export interface RegistroPrescricao { id: string; pacienteId: string; criadoEm: string; conteudo: Record<string, unknown>; }
export interface RegistroEvolucaoSOAP {
  id: string; pacienteId: string; criadoEm: string;
  medico: string;
  subjetivo: string; objetivo: string; avaliacao: string; plano: string;
}

export type StatusInternacao = "internado" | "critico" | "alta" | "obito";

export interface Internacao {
  id: string;
  pacienteId: string;
  pacienteNome: string;
  especie: string;
  raca: string;
  leito: string;
  responsavel: string;
  tutorNome: string;
  tutorTelefone?: string;
  diagnostico: string;
  observacoes?: string;
  status: StatusInternacao;
  criadoEm: string;
  altaEm?: string;
}
