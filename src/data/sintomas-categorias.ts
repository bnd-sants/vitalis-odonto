import type { EspecialidadeId } from "@/config/municipio";
import { Wind, Soup, Footprints, Eye, Sparkles, Droplet, type LucideIcon } from "lucide-react";

export interface ItemSintoma {
  id: string;
  label: string;
  pesos: Partial<Record<EspecialidadeId, number>>;
  redFlag?: boolean;
}

export interface CategoriaSintoma {
  id: string;
  nome: string;
  icone: LucideIcon;
  cor: string;
  textoCor: string;
  itens: ItemSintoma[];
}

export const categoriasParte1: CategoriaSintoma[] = [
  {
    id: "respiracao", nome: "Respiração", icone: Wind,
    cor: "border-t-success", textoCor: "text-success-700",
    itens: [
      { id: "resp-tosse", label: "Tosse persistente", pesos: { cardiologia: 3 } },
      { id: "resp-espirro", label: "Espirros frequentes", pesos: { cardiologia: 1 } },
      { id: "resp-secrecao", label: "Coriza / secreção nasal", pesos: { cardiologia: 2 } },
      { id: "resp-rapido", label: "Respiração rápida ou falta de ar", pesos: { cardiologia: 4 }, redFlag: true },
      { id: "resp-chiado", label: "Chiado no peito", pesos: { cardiologia: 4 }, redFlag: true },
    ],
  },
  {
    id: "estomago", nome: "Estômago e Intestino", icone: Soup,
    cor: "border-t-success", textoCor: "text-success-700",
    itens: [
      { id: "gi-vomito", label: "Vômito", pesos: { nefrologia: 2, oncologia: 1 } },
      { id: "gi-diarreia", label: "Diarreia", pesos: { nefrologia: 1 } },
      { id: "gi-barriga", label: "Abdome inchado ou dor abdominal", pesos: { oncologia: 2 }, redFlag: true },
      { id: "gi-engoliu", label: "Engoliu corpo estranho", pesos: { traumatologia: 3 }, redFlag: true },
      { id: "gi-intoxicacao", label: "Ingeriu substância suspeita", pesos: { traumatologia: 2 }, redFlag: true },
      { id: "gi-constipacao", label: "Prisão de ventre", pesos: { oncologia: 1 } },
      { id: "gi-sangue", label: "Fezes com sangue", pesos: { oncologia: 2 }, redFlag: true },
      { id: "gi-nausea", label: "Náusea intensa sem vomitar", pesos: { traumatologia: 3 }, redFlag: true },
    ],
  },
  {
    id: "movimento", nome: "Movimento", icone: Footprints,
    cor: "border-t-primary", textoCor: "text-primary",
    itens: [
      { id: "mov-mancando", label: "Mancando", pesos: { ortopedia: 4 } },
      { id: "mov-nao-anda", label: "Não consegue andar", pesos: { ortopedia: 4, traumatologia: 3 }, redFlag: true },
      { id: "mov-tremores", label: "Tremores", pesos: { traumatologia: 1 } },
      { id: "mov-tontura", label: "Tontura ou desequilíbrio", pesos: {}, redFlag: true },
      { id: "mov-paralisia", label: "Perda de força nas pernas", pesos: { ortopedia: 5, traumatologia: 4 }, redFlag: true },
    ],
  },
];

export const categoriasParte2: CategoriaSintoma[] = [
  {
    id: "olhos-ouvidos", nome: "Olhos e Ouvidos", icone: Eye,
    cor: "border-t-success", textoCor: "text-success-700",
    itens: [
      { id: "oo-olho-vermelho", label: "Olhos muito vermelhos", pesos: { dermatologia: 2 } },
      { id: "oo-olho-secrecao", label: "Olhos com secreção", pesos: { dermatologia: 2 } },
      { id: "oo-ouvido-secrecao", label: "Ouvidos com secreção", pesos: { dermatologia: 3 } },
      { id: "oo-ouvido-dor", label: "Dor de ouvido intensa", pesos: { dermatologia: 3 } },
      { id: "oo-audicao", label: "Perda súbita de audição", pesos: { dermatologia: 4 } },
    ],
  },
  {
    id: "pele", nome: "Pele", icone: Sparkles,
    cor: "border-t-[color:var(--accent)]", textoCor: "text-fuchsia-700",
    itens: [
      { id: "pele-coceira", label: "Coceira", pesos: { dermatologia: 5 } },
      { id: "pele-feridas", label: "Feridas ou úlceras", pesos: { dermatologia: 4 } },
      { id: "pele-erupcao", label: "Erupção cutânea (manchas vermelhas)", pesos: { dermatologia: 4, endocrinologia: 1 } },
      { id: "pele-nodulo", label: "Uma ou mais nódulos na pele", pesos: { oncologia: 5 } },
      { id: "pele-manchas", label: "Manchas escuras", pesos: { dermatologia: 3 } },
    ],
  },
  {
    id: "urina", nome: "Urina", icone: Droplet,
    cor: "border-t-warning", textoCor: "text-warning-700",
    itens: [
      { id: "ur-dificuldade", label: "Dificuldade ou dor para urinar", pesos: { nefrologia: 5 }, redFlag: true },
      { id: "ur-sangue", label: "Sangue na urina", pesos: { nefrologia: 4 }, redFlag: true },
      { id: "ur-frequente", label: "Vontade de urinar toda hora", pesos: { nefrologia: 4 } },
      { id: "ur-muita-sede", label: "Sede excessiva + urina em excesso", pesos: { nefrologia: 3, endocrinologia: 3 } },
      { id: "ur-nao-urina", label: "Não urina há mais de 24h", pesos: { nefrologia: 5 }, redFlag: true },
    ],
  },
];

export const todasCategorias: CategoriaSintoma[] = [...categoriasParte1, ...categoriasParte2];

export function getItemById(id: string): ItemSintoma | undefined {
  for (const c of todasCategorias) {
    const it = c.itens.find((i) => i.id === id);
    if (it) return it;
  }
  return undefined;
}

export interface MotorResultadoCategorias {
  scores: Partial<Record<EspecialidadeId, number>>;
  ranking: { especialidade: EspecialidadeId; score: number }[];
  redFlags: string[];
  sugestao: EspecialidadeId | "urgencia";
  prioridade: "alta" | "media" | "baixa";
}

export function calcularDeSelecionados(ids: string[]): MotorResultadoCategorias {
  const scores: Partial<Record<EspecialidadeId, number>> = {};
  const redFlags: string[] = [];
  for (const id of ids) {
    const it = getItemById(id);
    if (!it) continue;
    if (it.redFlag) redFlags.push(id);
    for (const [esp, p] of Object.entries(it.pesos) as [EspecialidadeId, number][]) {
      scores[esp] = (scores[esp] ?? 0) + p;
    }
  }
  const ranking = (Object.entries(scores) as [EspecialidadeId, number][])
    .map(([especialidade, score]) => ({ especialidade, score }))
    .sort((a, b) => b.score - a.score);
  const sugestao: EspecialidadeId | "urgencia" =
    redFlags.length > 0 ? "urgencia" : ranking[0]?.especialidade ?? "clinica-medica";
  const prioridade: "alta" | "media" | "baixa" =
    redFlags.length > 0 ? "alta" : (ranking[0]?.score ?? 0) >= 5 ? "media" : "baixa";
  return { scores, ranking, redFlags, sugestao, prioridade };
}
