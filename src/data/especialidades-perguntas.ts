import type { EspecialidadeId } from "@/config/municipio";
import { Heart, Sparkles, Bone, Stethoscope, Activity, Microscope, FlaskConical, type LucideIcon } from "lucide-react";

export type TipoPergunta = "simnao" | "checkbox" | "select" | "slider" | "textarea";

export interface Pergunta {
  id: string; tipo: TipoPergunta; label: string;
  opcoes?: string[]; placeholder?: string;
  min?: number; max?: number; minLabel?: string; maxLabel?: string;
  obrigatorio?: boolean;
}

export interface BlocoEspecialidade {
  id: EspecialidadeId | "geral";
  nome: string; titulo: string; subtitulo: string;
  icone: LucideIcon;
  perguntas: Pergunta[];
}

const tempoOpcoes = ["Menos de 24h", "1 a 3 dias", "Mais de uma semana", "Meses"];
const tempoOpcoesSelect = ["Selecione uma opção", ...tempoOpcoes];

export const blocosEspecialidade: Partial<Record<EspecialidadeId | "geral", BlocoEspecialidade>> = {
  cardiologia: {
    id: "cardiologia", nome: "Cardiologia", titulo: "Avaliação Cardiológica",
    subtitulo: "Preencha os dados clínicos para encaminhamento.", icone: Heart,
    perguntas: [
      { id: "cansaco", tipo: "simnao", label: "O paciente apresenta cansaço excessivo?" },
      { id: "respirar", tipo: "simnao", label: "Existe falta de ar?" },
      { id: "tosse", tipo: "checkbox", label: "Tosse frequente?", opcoes: ["Seca", "Produtiva", "À noite", "Após esforço"] },
      { id: "desmaio", tipo: "simnao", label: "Desmaia ou sente tontura?" },
      { id: "intensidade", tipo: "slider", label: "Intensidade (1 a 5)", min: 1, max: 5, minLabel: "Leve (1)", maxLabel: "Grave/Urgente (5)" },
      { id: "tempo", tipo: "select", label: "Há quanto tempo?", opcoes: tempoOpcoesSelect },
      { id: "obs", tipo: "textarea", label: "Observações", placeholder: "Medicações em uso..." },
    ],
  },
  geral: {
    id: "geral", nome: "Clínica Médica", titulo: "Avaliação Clínica Geral",
    subtitulo: "Conte mais sobre o que está acontecendo.", icone: Stethoscope,
    perguntas: [
      { id: "consciencia", tipo: "select", label: "Como o paciente está agora?", opcoes: ["Selecione", "Alerta", "Sonolento", "Confuso", "Inconsciente"] },
      { id: "apetite", tipo: "select", label: "Apetite:", opcoes: ["Selecione", "Normal", "Reduzido", "Ausente"] },
      { id: "sintomas", tipo: "checkbox", label: "Sinais observados:", opcoes: ["Vômito", "Diarreia", "Febre", "Tremor", "Cansaço", "Outro"] },
      { id: "intensidade", tipo: "slider", label: "Intensidade (1 a 5)", min: 1, max: 5, minLabel: "Leve", maxLabel: "Grave/Urgente" },
      { id: "tempo", tipo: "select", label: "Há quanto tempo?", opcoes: tempoOpcoesSelect },
      { id: "obs", tipo: "textarea", label: "Observações", placeholder: "Descreva detalhes relevantes..." },
    ],
  },
};

export const motivosConsulta: { id: EspecialidadeId | "geral"; label: string; desc: string }[] = [
  { id: "geral", label: "Clínica Médica / Sintomas diversos", desc: "Vômito, diarreia, febre, cansaço." },
  { id: "dermatologia", label: "Pele, cabelo ou ouvido", desc: "Coceira, erupções, feridas." },
  { id: "cardiologia", label: "Respiração ou coração", desc: "Tosse, cansaço, dor no peito." },
  { id: "ortopedia", label: "Dor articular ou dificuldade motora", desc: "Dor ao andar, rigidez." },
  { id: "traumatologia", label: "Trauma recente", desc: "Queda, acidente, ferimento." },
  { id: "nefrologia", label: "Urina ou sede excessiva", desc: "Bebe muita água, urina demais." },
  { id: "oncologia", label: "Caroço ou nódulo", desc: "Massa palpável, perda de peso." },
  { id: "endocrinologia", label: "Alterações de peso ou apetite", desc: "Ganho/perda de peso sem causa clara." },
];
