import { type ReactNode } from "react";
import { create, type StateCreator } from "zustand";
import { calcularMotor, gerarProtocolo, gerarProtocoloAgendamento } from "@/lib/triagem";
import type {
  Triagem, ValidacaoDecisao, Agendamento, StatusAgendamento, Papel, RascunhoTriagem,
  RegistroAnamnese, RegistroExameFisico, RegistroDiagnostico, RegistroPrescricao,
  RegistroEvolucaoSOAP, Internacao, StatusInternacao,
} from "@/data/types";

import { veterinarios } from "@/data/veterinarios";
import { nomeEspecialidade } from "@/config/municipio";

export type { Papel } from "@/data/types";

const minutosAtras = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const seedTriagens: Triagem[] = [
  (() => {
    const sintomas = ["dispneia", "mucosa-palida", "cansaco"];
    const r = calcularMotor(sintomas);
    return {
      id: "t-001",
      protocolo: gerarProtocolo(47),
      animal: { nome: "Sr. José Almeida", especie: "adulto", raca: "Adulto 68 anos", sexo: "masculino", idade: "68 anos" },
      tutor: { nome: "Marina Almeida (filha)", telefone: "(91) 99102 4411" },
      canal: "online",
      etapas: {
        sintomas,
        estadoAtual: { consciencia: "sonolento", apetite: "ausente", hidratacao: "moderada", comportamento: "isolado" },
        tempo: { inicio: "há 3 horas", duracao: "agudo" },
        ambiente: { ambiente: "casa", contatoOutros: false, vacinado: true },
        observacoes: "Está ofegante desde a manhã, muito pálido. Não quer levantar.",
        chipsIA: ["dispneia", "mucosa-palida"],
      },
      redFlags: r.redFlags, scores: r.scores, sugestao: r.sugestao, prioridade: r.prioridade,
      status: "pendente", criadoEm: minutosAtras(6),
    };
  })(),
  (() => {
    const sintomas = ["claudicacao", "dor-membro", "trauma"];
    const r = calcularMotor(sintomas);
    return {
      id: "t-002",
      protocolo: gerarProtocolo(48),
      animal: { nome: "Rafael Lopes Maia", especie: "adulto", raca: "Adulto 34 anos", sexo: "masculino", idade: "34 anos" },
      tutor: { nome: "Rafael Lopes Maia", telefone: "(91) 98231 7720" },
      canal: "movel",
      etapas: {
        sintomas,
        estadoAtual: { consciencia: "alerta", apetite: "reduzido", hidratacao: "normal", comportamento: "agitado" },
        tempo: { inicio: "há 1 dia", duracao: "agudo" },
        ambiente: { ambiente: "trabalho", contatoOutros: true, vacinado: false },
        observacoes: "Mancando da perna esquerda após queda em obra. Não suporta o peso.",
        chipsIA: ["claudicacao", "trauma"],
      },
      redFlags: r.redFlags, scores: r.scores, sugestao: r.sugestao, prioridade: r.prioridade,
      status: "pendente", criadoEm: minutosAtras(22),
    };
  })(),
  (() => {
    const sintomas = ["poliuria", "sede", "perda-peso"];
    const r = calcularMotor(sintomas);
    return {
      id: "t-003",
      protocolo: gerarProtocolo(49),
      animal: { nome: "Sra. Cláudia Bezerra", especie: "idoso", raca: "Idoso 72 anos", sexo: "feminino", idade: "72 anos" },
      tutor: { nome: "Cláudia Bezerra", telefone: "(91) 99877 1240" },
      canal: "online",
      etapas: {
        sintomas,
        estadoAtual: { consciencia: "alerta", apetite: "reduzido", hidratacao: "leve", comportamento: "normal" },
        tempo: { inicio: "há 3 semanas", duracao: "crônico" },
        ambiente: { ambiente: "casa", contatoOutros: false, vacinado: true },
        observacoes: "Bebendo muita água, urinando demais e perdeu peso.",
        chipsIA: ["poliuria", "sede", "perda-peso"],
      },
      redFlags: r.redFlags, scores: r.scores, sugestao: r.sugestao, prioridade: r.prioridade,
      status: "pendente", criadoEm: minutosAtras(38),
    };
  })(),
];

const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const amanhaISO = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const seedAgs: Agendamento[] = [
  { vet: "med-rs", h: "08:00", tutor: "Marina Almeida", paciente: "Sr. José Almeida", st: "confirmado", obs: "Retorno cardiológico" },
  { vet: "med-rs", h: "09:00", tutor: "Carla Dias", paciente: "Ana Dias", st: "check-in" },
  { vet: "med-am", h: "08:30", tutor: "Roberto Pinto", paciente: "Roberto Pinto", st: "em-atendimento" },
  { vet: "med-am", h: "10:00", tutor: "Eduardo Lima", paciente: "Eduardo Lima", st: "pendente" },
  { vet: "med-ms", h: "09:30", tutor: "Rafael Lopes Maia", paciente: "Rafael Lopes Maia", st: "confirmado", obs: "Pós-cirúrgico" },
  { vet: "med-cl", h: "11:00", tutor: "Henrique Sales", paciente: "Henrique Sales", st: "confirmado" },
  { vet: "med-jp", h: "14:00", tutor: "Cláudia Bezerra", paciente: "Sra. Cláudia Bezerra", st: "pendente" },
].map((s, i) => {
  const v = veterinarios.find((x) => x.id === s.vet)!;
  return {
    id: `ag-seed-${i}`,
    protocolo: gerarProtocoloAgendamento(),
    especialidadeId: v.especialidadeId,
    especialidadeNome: nomeEspecialidade(v.especialidadeId),
    dataISO: i % 4 === 3 ? amanhaISO() : hojeISO(),
    horario: s.h,
    criadoEm: new Date().toISOString(),
    status: s.st as StatusAgendamento,
    profissionalId: v.id,
    profissionalNome: v.nome,
    unidadeId: v.unidadeId,
    tutorNome: s.tutor,
    animalNome: s.paciente,
    duracaoMin: 30,
    observacoes: s.obs,
  } satisfies Agendamento;
});

let seq = 100;

export interface TutorSlice {
  papel: Papel;
  setPapel: (p: Papel) => void;
  rascunho: RascunhoTriagem;
  setRascunho: (r: RascunhoTriagem) => void;
  resetRascunho: () => void;
  agendamentos: Agendamento[];
  criarAgendamento: (parcial: Omit<Agendamento, "id" | "protocolo" | "criadoEm">) => Agendamento;
  atualizarStatusAgendamento: (id: string, status: StatusAgendamento) => void;
  removerAgendamento: (id: string) => void;
  ultimoAgendamentoId?: string;
  setUltimoAgendamentoId: (id?: string) => void;
}

export interface TriagemSlice {
  triagens: Triagem[];
  decisoes: ValidacaoDecisao[];
  adicionarTriagem: (parcial: Omit<Triagem, "id" | "protocolo" | "criadoEm" | "status" | "redFlags" | "scores" | "sugestao" | "prioridade">) => Triagem;
  decidir: (d: ValidacaoDecisao) => void;
  ultimaTriagemId?: string;
  setUltimaTriagemId: (id?: string) => void;
}

export type StatusExame = "solicitado" | "em_analise" | "concluido";

export interface ItemEstoque {
  id: string; nome: string; categoria: string;
  quantidade: number; alertaMinimo: number; unidade?: string;
}

export interface EstoqueSlice {
  estoque: ItemEstoque[];
  atualizarQuantidadeEstoque: (id: string, novaQuantidade: number) => void;
  ajustarQuantidadeEstoque: (id: string, delta: number) => void;
}

export interface ProntuarioSlice {
  anamneses: RegistroAnamnese[];
  examesFisicos: RegistroExameFisico[];
  diagnosticos: RegistroDiagnostico[];
  prescricoes: RegistroPrescricao[];
  evolucoesSOAP: RegistroEvolucaoSOAP[];
  internacoes: Internacao[];
  salvarAnamnese: (r: Omit<RegistroAnamnese, "id" | "criadoEm">) => RegistroAnamnese;
  salvarExameFisico: (r: Omit<RegistroExameFisico, "id" | "criadoEm">) => RegistroExameFisico;
  salvarDiagnostico: (r: Omit<RegistroDiagnostico, "id" | "criadoEm">) => RegistroDiagnostico;
  salvarPrescricao: (r: Omit<RegistroPrescricao, "id" | "criadoEm">) => RegistroPrescricao;
  salvarEvolucaoSOAP: (r: Omit<RegistroEvolucaoSOAP, "id" | "criadoEm">) => RegistroEvolucaoSOAP;
  adicionarInternacao: (r: Omit<Internacao, "id" | "criadoEm" | "status"> & { status?: StatusInternacao }) => Internacao;
  alterarStatusInternacao: (id: string, status: StatusInternacao) => void;
  atualizarStatusExame: (diagnosticoId: string, exameId: string, novoStatus: StatusExame) => void;
}

export type RootState = TutorSlice & TriagemSlice & ProntuarioSlice & EstoqueSlice;

const createTutorSlice: StateCreator<RootState, [], [], TutorSlice> = (set) => ({
  papel: "paciente",
  setPapel: (papel) => set({ papel }),
  rascunho: { sintomas: [] },
  setRascunho: (rascunho) => set({ rascunho }),
  resetRascunho: () => set({ rascunho: { sintomas: [] } }),
  agendamentos: seedAgs,
  criarAgendamento: (parcial) => {
    const a: Agendamento = { ...parcial, id: `ag-${Date.now().toString(36)}`, protocolo: gerarProtocoloAgendamento(), criadoEm: new Date().toISOString() };
    set((s) => ({ agendamentos: [a, ...s.agendamentos] }));
    return a;
  },
  atualizarStatusAgendamento: (id, status) =>
    set((s) => ({ agendamentos: s.agendamentos.map((a) => (a.id === id ? { ...a, status } : a)) })),
  removerAgendamento: (id) => set((s) => ({ agendamentos: s.agendamentos.filter((a) => a.id !== id) })),
  ultimoAgendamentoId: undefined,
  setUltimoAgendamentoId: (ultimoAgendamentoId) => set({ ultimoAgendamentoId }),
});

const createTriagemSlice: StateCreator<RootState, [], [], TriagemSlice> = (set) => ({
  triagens: seedTriagens,
  decisoes: [],
  adicionarTriagem: (parcial) => {
    const motor = calcularMotor(parcial.etapas.sintomas);
    const t: Triagem = {
      ...parcial, id: `t-${(++seq).toString().padStart(3, "0")}`,
      protocolo: gerarProtocolo(seq), criadoEm: new Date().toISOString(),
      redFlags: motor.redFlags, scores: motor.scores, sugestao: motor.sugestao, prioridade: motor.prioridade,
      status: motor.redFlags.length > 0 ? "urgencia" : "pendente",
    };
    set((s) => ({ triagens: [t, ...s.triagens] }));
    return t;
  },
  decidir: (d) =>
    set((s) => ({
      decisoes: [...s.decisoes, d],
      triagens: s.triagens.map((t) =>
        t.id === d.triagemId
          ? { ...t, status: d.acao === "urgencia" ? "urgencia" : d.acao === "redirecionar" ? "redirecionada" : "validada" }
          : t,
      ),
    })),
  ultimaTriagemId: undefined,
  setUltimaTriagemId: (ultimaTriagemId) => set({ ultimaTriagemId }),
});

const novoRegistro = <T,>(r: T): T & { id: string; criadoEm: string } => ({
  ...r, id: crypto.randomUUID(), criadoEm: new Date().toISOString(),
});

const createProntuarioSlice: StateCreator<RootState, [], [], ProntuarioSlice> = (set) => ({
  anamneses: [], examesFisicos: [], diagnosticos: [], prescricoes: [],
  evolucoesSOAP: [
    {
      id: "soap-seed-1", pacienteId: "int-seed-1", criadoEm: minutosAtras(180),
      medico: "Dra. Mariana Lima",
      subjetivo: "Familiar relata melhora discreta do apetite na última refeição.",
      objetivo: "FC 88 bpm, FR 22 mpm, T 38,2 °C. Mucosas coradas. Hidratação normal.",
      avaliacao: "Pneumonia em evolução favorável. Manter antibioticoterapia.",
      plano: "Manter fluidoterapia, antibiótico EV a cada 8h, reavaliar em 12h.",
    },
  ],
  internacoes: [
    {
      id: "int-seed-1", pacienteId: "int-seed-1", pacienteNome: "Sr. José Almeida",
      especie: "Adulto", raca: "68 anos", leito: "01", responsavel: "Dra. Mariana Lima",
      tutorNome: "Marina Almeida", tutorTelefone: "(91) 99102 4411",
      diagnostico: "Pneumonia grave", observacoes: "Alergia a penicilina.",
      status: "critico", criadoEm: minutosAtras(60 * 24 * 4),
    },
    {
      id: "int-seed-2", pacienteId: "int-seed-2", pacienteNome: "Sra. Luna Ferreira",
      especie: "Idoso", raca: "78 anos", leito: "03", responsavel: "Dr. Ricardo Silva",
      tutorNome: "Carla Dias", tutorTelefone: "(91) 98231 7720",
      diagnostico: "Insuficiência hepática", status: "internado", criadoEm: minutosAtras(60 * 24 * 2),
    },
  ],
  adicionarInternacao: (r) => {
    const reg: Internacao = { ...r, id: `int-${Date.now().toString(36)}`, status: r.status ?? "internado", criadoEm: new Date().toISOString() };
    set((s) => ({ internacoes: [reg, ...s.internacoes] }));
    return reg;
  },
  alterarStatusInternacao: (id, status) =>
    set((s) => ({
      internacoes: s.internacoes.map((i) =>
        i.id === id ? { ...i, status, altaEm: status === "alta" || status === "obito" ? new Date().toISOString() : i.altaEm } : i,
      ),
    })),
  salvarAnamnese: (r) => { const reg = novoRegistro(r); set((s) => ({ anamneses: [reg, ...s.anamneses] })); return reg; },
  salvarExameFisico: (r) => { const reg = novoRegistro(r); set((s) => ({ examesFisicos: [reg, ...s.examesFisicos] })); return reg; },
  salvarDiagnostico: (r) => { const reg = novoRegistro(r); set((s) => ({ diagnosticos: [reg, ...s.diagnosticos] })); return reg; },
  salvarPrescricao: (r) => { const reg = novoRegistro(r); set((s) => ({ prescricoes: [reg, ...s.prescricoes] })); return reg; },
  salvarEvolucaoSOAP: (r) => { const reg = novoRegistro(r); set((s) => ({ evolucoesSOAP: [reg, ...s.evolucoesSOAP] })); return reg; },
  atualizarStatusExame: (diagnosticoId, exameId, novoStatus) =>
    set((s) => ({
      diagnosticos: s.diagnosticos.map((d) => {
        if (d.id !== diagnosticoId) return d;
        const conteudo = { ...(d.conteudo as Record<string, unknown>) };
        const atual = (conteudo.statusExames as Record<string, StatusExame> | undefined) ?? {};
        conteudo.statusExames = { ...atual, [exameId]: novoStatus };
        return { ...d, conteudo };
      }),
    })),
});

const seedEstoque: ItemEstoque[] = [
  { id: "est-dipirona", nome: "Dipirona 500mg", categoria: "Medicamentos", quantidade: 28, alertaMinimo: 40, unidade: "Ampola" },
  { id: "est-seringa-5", nome: "Seringa 5ml", categoria: "Materiais Descartáveis", quantidade: 120, alertaMinimo: 50, unidade: "Unidade" },
  { id: "est-luva-m", nome: "Luvas de Procedimento M", categoria: "Materiais Descartáveis", quantidade: 18, alertaMinimo: 20, unidade: "Caixa 100un" },
  { id: "est-clorex", nome: "Clorexidina 2%", categoria: "Antissépticos", quantidade: 5, alertaMinimo: 10, unidade: "Frasco 100ml" },
  { id: "est-soro", nome: "Soro Fisiológico 0,9%", categoria: "Medicamentos", quantidade: 2, alertaMinimo: 20, unidade: "Frasco 500ml" },
  { id: "est-gaze", nome: "Compressa Gaze 7,5x7,5", categoria: "Materiais Descartáveis", quantidade: 0, alertaMinimo: 10, unidade: "Pacote 500un" },
  { id: "est-vacina-covid", nome: "Vacina COVID-19", categoria: "Vacinas", quantidade: 40, alertaMinimo: 20, unidade: "Dose" },
];

const createEstoqueSlice: StateCreator<RootState, [], [], EstoqueSlice> = (set) => ({
  estoque: seedEstoque,
  atualizarQuantidadeEstoque: (id, novaQuantidade) =>
    set((s) => ({ estoque: s.estoque.map((i) => (i.id === id ? { ...i, quantidade: Math.max(0, novaQuantidade) } : i)) })),
  ajustarQuantidadeEstoque: (id, delta) =>
    set((s) => ({ estoque: s.estoque.map((i) => (i.id === id ? { ...i, quantidade: Math.max(0, i.quantidade + delta) } : i)) })),
});

export const useStore = create<RootState>()((...a) => ({
  ...createTutorSlice(...a),
  ...createTriagemSlice(...a),
  ...createProntuarioSlice(...a),
  ...createEstoqueSlice(...a),
}));

export function VitalisStoreProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useVitalisStore(): RootState {
  return useStore((s) => s);
}
