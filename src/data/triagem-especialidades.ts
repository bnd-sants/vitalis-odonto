import { Heart, Sparkles, Activity, Droplet, Briefcase, Bone, type LucideIcon } from "lucide-react";

export type EspecialidadeTriagemId =
  | "cardiologia" | "dermatologia" | "endocrinologia"
  | "nefrologia" | "oncologia" | "ortopedia";

export type Pergunta =
  | { id: string; tipo: "simnao"; label: string }
  | { id: string; tipo: "checkbox"; label: string; opcoes: string[] }
  | { id: string; tipo: "select"; label: string; opcoes: string[]; placeholder?: string }
  | { id: string; tipo: "radio-vertical"; label: string; opcoes: string[] }
  | { id: string; tipo: "slider"; label: string; min?: number; max?: number; minLabel?: string; maxLabel?: string }
  | { id: string; tipo: "textarea"; label: string; placeholder?: string };

export interface BlocoEspecialidadeTriagem {
  id: EspecialidadeTriagemId;
  nome: string;
  titulo: string;
  subtitulo: string;
  icone: LucideIcon;
  corIconeBg: string;
  corIcone: string;
  perguntas: Pergunta[];
}

const tempoOpcoes = ["Menos de 24h", "1 a 3 dias", "Mais de uma semana", "Meses"];
const tempoSelect = ["Selecione uma opção", ...tempoOpcoes];

export const blocosTriagem: BlocoEspecialidadeTriagem[] = [
  {
    id: "cardiologia", nome: "Cardiologia",
    titulo: "Avaliação Cardiológica", subtitulo: "Preencha os dados clínicos para encaminhamento.",
    icone: Heart, corIconeBg: "bg-red-50", corIcone: "text-red-500",
    perguntas: [
      { id: "cansaco", tipo: "simnao", label: "O paciente apresenta cansaço excessivo aos esforços?" },
      { id: "respirar", tipo: "simnao", label: "Existe dificuldade para respirar (falta de ar)?" },
      { id: "tosse", tipo: "checkbox", label: "Há episódios de tosse frequente? (Selecione todas aplicáveis)",
        opcoes: ["Seca", "Produtiva", "À noite", "Após esforço"] },
      { id: "desmaio", tipo: "checkbox", label: "O paciente apresenta algum destes sinais?",
        opcoes: ["Desmaios", "Perda de equilíbrio", "Dor no peito", "Nenhum"] },
      { id: "intensidade", tipo: "slider", label: "Intensidade geral dos sinais clínicos (1 a 5)", min: 1, max: 5, minLabel: "Leve (1)", maxLabel: "Grave/Urgente (5)" },
      { id: "tempo", tipo: "select", label: "Há quanto tempo os sinais começaram?", opcoes: tempoSelect },
      { id: "obs", tipo: "textarea", label: "Observações Adicionais", placeholder: "Descreva outros sinais, comportamentos incomuns ou medicações em uso..." },
    ],
  },
  {
    id: "dermatologia", nome: "Dermatologia",
    titulo: "Sinais Clínicos Dermatológicos", subtitulo: "Informações detalhadas sobre a pele.",
    icone: Sparkles, corIconeBg: "bg-fuchsia-50", corIcone: "text-fuchsia-600",
    perguntas: [
      { id: "coceira", tipo: "simnao", label: "O paciente está com coceira?" },
      { id: "sinais", tipo: "checkbox", label: "Sinais observados:", opcoes: ["Erupção cutânea", "Feridas", "Manchas", "Vermelhidão", "Descamação", "Bolhas"] },
      { id: "regiao", tipo: "select", label: "Região do corpo afetada:", opcoes: ["Selecione a região principal", "Cabeça e pescoço", "Tronco", "Membros superiores", "Membros inferiores", "Generalizada"] },
      { id: "tempo", tipo: "radio-vertical", label: "Tempo de início dos sintomas:", opcoes: tempoOpcoes },
      { id: "desconforto", tipo: "simnao", label: "Desconforto constante?" },
      { id: "obs", tipo: "textarea", label: "Observações Adicionais (Opcional)", placeholder: "Descreva qualquer outro sinal ou detalhe relevante..." },
    ],
  },
  {
    id: "endocrinologia", nome: "Endocrinologia",
    titulo: "Avaliação Endocrinológica", subtitulo: "Alterações sistêmicas e comportamentais.",
    icone: Activity, corIconeBg: "bg-primary-50", corIcone: "text-primary",
    perguntas: [
      { id: "agua", tipo: "simnao", label: "O paciente está bebendo mais água que o normal?" },
      { id: "peso", tipo: "checkbox", label: "Houve alteração de peso recentemente?", opcoes: ["Aumento de peso", "Perda de peso", "Sem alteração"] },
      { id: "apetite", tipo: "simnao", label: "Existe aumento excessivo do apetite?" },
      { id: "pelagem", tipo: "checkbox", label: "O paciente apresenta alguma destas alterações?", opcoes: ["Queda de cabelo", "Alterações na pele", "Nenhuma"] },
      { id: "comportamento", tipo: "checkbox", label: "Houve mudanças em algum dos itens abaixo?", opcoes: ["Humor", "Nível de energia", "Sono", "Nenhuma mudança"] },
      { id: "urina", tipo: "simnao", label: "O paciente urina com frequência aumentada?" },
      { id: "intensidade", tipo: "slider", label: "Intensidade geral (1 a 5):", min: 1, max: 5, minLabel: "Leve (1)", maxLabel: "Grave/Urgente (5)" },
      { id: "tempo", tipo: "select", label: "Há quanto tempo os sinais começaram?", opcoes: tempoSelect },
      { id: "obs", tipo: "textarea", label: "Observações Adicionais:", placeholder: "Medicações em uso, doenças prévias..." },
    ],
  },
  {
    id: "nefrologia", nome: "Nefrologia",
    titulo: "Avaliação Nefrológica", subtitulo: "Preencha os detalhes clínicos.",
    icone: Droplet, corIconeBg: "bg-primary-50", corIcone: "text-primary",
    perguntas: [
      { id: "urina-freq", tipo: "simnao", label: "O paciente está urinando com frequência aumentada?" },
      { id: "dor", tipo: "checkbox", label: "Sinais ao urinar?", opcoes: ["Dificuldade", "Dor ou ardência", "Urgência", "Nenhum"] },
      { id: "sangue", tipo: "simnao", label: "Houve presença de sangue na urina?" },
      { id: "agua", tipo: "simnao", label: "Está bebendo mais água que o normal?" },
      { id: "associados", tipo: "checkbox", label: "Sintomas associados:", opcoes: ["Perda de apetite", "Perda de peso", "Vômitos", "Cansaço", "Inchaço"] },
      { id: "intensidade", tipo: "slider", label: "Intensidade (1 a 5):", min: 1, max: 5, minLabel: "Leve (1)", maxLabel: "Grave/Urgente (5)" },
      { id: "tempo", tipo: "select", label: "Há quanto tempo começou?", opcoes: tempoSelect },
      { id: "obs", tipo: "textarea", label: "Observações:", placeholder: "Histórico renal, medicações..." },
    ],
  },
  {
    id: "oncologia", nome: "Oncologia",
    titulo: "Avaliação Oncológica", subtitulo: "Responda às perguntas sobre o estado de saúde.",
    icone: Briefcase, corIconeBg: "bg-primary-50", corIcone: "text-primary",
    perguntas: [
      { id: "nodulos", tipo: "simnao", label: "O paciente possui caroços ou nódulos visíveis/palpáveis?" },
      { id: "crescimento", tipo: "simnao", label: "Houve crescimento recente dessas alterações?" },
      { id: "dor", tipo: "checkbox", label: "Sinais na região do nódulo:", opcoes: ["Dor", "Sensibilidade ao toque", "Vermelhidão", "Nenhum"] },
      { id: "peso", tipo: "simnao", label: "Existe perda de peso sem causa aparente?" },
      { id: "apetite", tipo: "simnao", label: "Houve perda de apetite recentemente?" },
      { id: "associados", tipo: "checkbox", label: "Sinais associados:", opcoes: ["Cansaço excessivo", "Sudorese noturna", "Feridas que não cicatrizam", "Febre persistente"] },
      { id: "intensidade", tipo: "slider", label: "Intensidade (1 a 5):", min: 1, max: 5, minLabel: "Leve (1)", maxLabel: "Grave/Urgente (5)" },
      { id: "tempo", tipo: "select", label: "Há quanto tempo foi percebido?", opcoes: tempoSelect },
      { id: "obs", tipo: "textarea", label: "Observações:", placeholder: "Descreva qualquer outro detalhe importante..." },
    ],
  },
  {
    id: "ortopedia", nome: "Ortopedia",
    titulo: "Avaliação Ortopédica", subtitulo: "Detalhes sobre locomoção, dor e equilíbrio.",
    icone: Bone, corIconeBg: "bg-primary-50", corIcone: "text-primary",
    perguntas: [
      { id: "andar", tipo: "simnao", label: "O paciente apresenta dificuldade para andar?" },
      { id: "mancar", tipo: "checkbox", label: "Sinais observados:", opcoes: ["Mancar", "Perda de equilíbrio", "Rigidez", "Nenhum"] },
      { id: "trauma", tipo: "simnao", label: "Houve alguma queda, trauma ou acidente recente?" },
      { id: "dor", tipo: "simnao", label: "O paciente sente dor ao se movimentar?" },
      { id: "inchaco", tipo: "simnao", label: "Existe inchaço em articulações ou membros?" },
      { id: "evita", tipo: "checkbox", label: "O paciente evita alguma destas atividades?", opcoes: ["Subir escadas", "Correr", "Levantar peso", "Nenhuma"] },
      { id: "intensidade", tipo: "slider", label: "Intensidade da dor (1 a 5)", min: 1, max: 5, minLabel: "Leve (1)", maxLabel: "Grave/Urgente (5)" },
      { id: "regiao", tipo: "checkbox", label: "Qual região do corpo parece afetada?", opcoes: ["Braço direito", "Braço esquerdo", "Perna direita", "Perna esquerda", "Coluna/Dorso"] },
      { id: "tempo", tipo: "select", label: "Há quanto tempo começou?", opcoes: tempoSelect },
      { id: "obs", tipo: "textarea", label: "Observações", placeholder: "Descreva qualquer outro sinal ou comportamento incomum..." },
    ],
  },
];

export type RespostasEspecialidades = Record<string, Record<string, unknown>>;
