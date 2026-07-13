import type { EspecialidadeId } from "@/config/municipio";

export interface Sintoma {
  id: string;
  nome: string;
  sistema: "pele" | "respiratorio" | "cardio" | "urinario" | "digestivo" | "locomotor" | "geral" | "neuro";
  pesos: Partial<Record<EspecialidadeId, number>>;
  redFlag?: boolean;
}

export const sintomas: Sintoma[] = [
  { id: "prurido", nome: "Coceira intensa", sistema: "pele", pesos: { dermatologia: 5 } },
  { id: "erupcao", nome: "Erupção cutânea", sistema: "pele", pesos: { dermatologia: 4 } },
  { id: "otite", nome: "Dor de ouvido", sistema: "pele", pesos: { dermatologia: 3 } },
  { id: "poliuria", nome: "Urina em excesso", sistema: "urinario", pesos: { nefrologia: 5, endocrinologia: 2 } },
  { id: "sede", nome: "Aumento de sede", sistema: "geral", pesos: { nefrologia: 3, endocrinologia: 3 } },
  { id: "perda-peso", nome: "Perda de peso", sistema: "geral", pesos: { oncologia: 3, nefrologia: 2, endocrinologia: 2 } },
  { id: "vomito-cronico", nome: "Vômito recorrente", sistema: "digestivo", pesos: { nefrologia: 3, oncologia: 2 } },
  { id: "dispneia", nome: "Falta de ar", sistema: "respiratorio", pesos: { cardiologia: 5 }, redFlag: true },
  { id: "cansaco", nome: "Cansaço aos esforços", sistema: "cardio", pesos: { cardiologia: 4 } },
  { id: "tosse", nome: "Tosse", sistema: "respiratorio", pesos: { cardiologia: 3 } },
  { id: "claudicacao", nome: "Dificuldade para andar", sistema: "locomotor", pesos: { ortopedia: 5, traumatologia: 3 } },
  { id: "dor-membro", nome: "Dor em membro", sistema: "locomotor", pesos: { ortopedia: 4, traumatologia: 4 } },
  { id: "trauma", nome: "Trauma recente (queda, acidente)", sistema: "locomotor", pesos: { traumatologia: 5 } },
  { id: "nodulo", nome: "Nódulo ou caroço palpável", sistema: "geral", pesos: { oncologia: 5 } },
  { id: "convulsao", nome: "Convulsão", sistema: "neuro", pesos: {}, redFlag: true },
  { id: "sangramento", nome: "Sangramento ativo", sistema: "geral", pesos: { traumatologia: 3 }, redFlag: true },
  { id: "distensao", nome: "Abdome distendido de início agudo", sistema: "digestivo", pesos: {}, redFlag: true },
  { id: "colapso", nome: "Desmaio ou perda de consciência", sistema: "cardio", pesos: { cardiologia: 3 }, redFlag: true },
  { id: "toxico", nome: "Ingestão de substância tóxica", sistema: "geral", pesos: {}, redFlag: true },
  { id: "anuria", nome: "Ausência de urina por mais de 24h", sistema: "urinario", pesos: { nefrologia: 3 }, redFlag: true },
  { id: "mucosa-palida", nome: "Palidez ou cianose", sistema: "geral", pesos: {}, redFlag: true },
  { id: "dor-toracica", nome: "Dor no peito", sistema: "cardio", pesos: { cardiologia: 5 }, redFlag: true },
  { id: "febre-alta", nome: "Febre alta persistente", sistema: "geral", pesos: {}, redFlag: true },
];

export const sintomaPorId = (id: string) => sintomas.find((s) => s.id === id);

export const sistemasLabel: Record<Sintoma["sistema"], string> = {
  pele: "Pele",
  respiratorio: "Respiratório",
  cardio: "Cardiovascular",
  urinario: "Urinário",
  digestivo: "Digestivo",
  locomotor: "Locomotor",
  geral: "Sinais gerais",
  neuro: "Neurológico",
};

export const inferirSintomas = (texto: string): string[] => {
  const t = texto.toLowerCase();
  const hits: string[] = [];
  const map: Record<string, string> = {
    "coçando": "prurido", "coceira": "prurido",
    "erupção": "erupcao", "brotoeja": "erupcao",
    "dor no ouvido": "otite",
    "urinando muito": "poliuria",
    "muita sede": "sede",
    "emagreceu": "perda-peso", "perdeu peso": "perda-peso",
    "vomitando": "vomito-cronico", "vômito": "vomito-cronico",
    "falta de ar": "dispneia", "sem ar": "dispneia",
    "cansado": "cansaco",
    "tosse": "tosse", "tossindo": "tosse",
    "mancando": "claudicacao",
    "dor na perna": "dor-membro",
    "caiu": "trauma", "acidente": "trauma",
    "caroço": "nodulo", "nódulo": "nodulo",
    "convulsão": "convulsao",
    "sangrando": "sangramento",
    "barriga inchada": "distensao",
    "desmaiou": "colapso",
    "intoxicado": "toxico",
    "não urina": "anuria",
    "pálido": "mucosa-palida",
    "dor no peito": "dor-toracica",
    "febre alta": "febre-alta",
  };
  for (const [k, id] of Object.entries(map)) if (t.includes(k) && !hits.includes(id)) hits.push(id);
  return hits;
};
