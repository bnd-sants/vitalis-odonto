export interface ImagemItem { id: string; label: string; desc?: string; }
export interface ImagemSubgrupo { nome: string; itens: ImagemItem[]; }
export interface ImagemCategoria { id: string; nome: string; subgrupos?: ImagemSubgrupo[]; itens?: ImagemItem[]; }

const mk = (prefix: string, labels: string[]): ImagemItem[] =>
  labels.map((label) => ({
    id: `img-${prefix}-${label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`,
    label,
  }));

export const categoriasImagem: ImagemCategoria[] = [
  {
    id: "radiografia", nome: "Radiografia",
    subgrupos: [
      { nome: "Crânio", itens: mk("rx-cranio", ["Crânio", "Seios da face", "Face"]) },
      { nome: "Coluna", itens: mk("rx-coluna", ["Cervical", "Torácica", "Lombar", "Sacral"]) },
      { nome: "Tórax", itens: mk("rx-torax", ["Tórax PA", "Tórax perfil"]) },
      { nome: "Abdome", itens: mk("rx-abd", ["Abdome agudo", "Abdome simples"]) },
      { nome: "Membros Superiores", itens: mk("rx-ms", ["Ombro", "Úmero", "Cotovelo", "Antebraço", "Punho", "Mão"]) },
      { nome: "Membros Inferiores", itens: mk("rx-mi", ["Quadril", "Fêmur", "Joelho", "Tíbia", "Tornozelo", "Pé"]) },
    ],
  },
  {
    id: "ultrassonografia", nome: "Ultrassonografia",
    subgrupos: [
      { nome: "Modalidades", itens: mk("us-mod", ["Abdome total", "Pélvica", "Obstétrica", "Tireoide", "Vascular", "Musculoesquelética"]) },
      { nome: "Órgãos", itens: mk("us-orgao", ["Fígado", "Vesícula biliar", "Baço", "Pâncreas", "Rins", "Bexiga", "Próstata", "Útero", "Ovários", "Tireoide"]) },
    ],
  },
  { id: "tomografia", nome: "Tomografia (TC)", itens: mk("tc", ["TC de crânio", "TC de tórax", "TC de abdome", "TC de coluna"]) },
  { id: "ressonancia", nome: "Ressonância (RM)", itens: mk("rm", ["RM de crânio", "RM de coluna", "RM de joelho", "RM de ombro"]) },
  { id: "ecocardiograma", nome: "Ecocardiograma", itens: mk("eco", ["Ecocardiograma transtorácico", "Ecocardiograma com Doppler", "Ecocardiograma de estresse"]) },
  { id: "eletrocardiograma", nome: "Eletrocardiograma", itens: mk("ecg", ["ECG de repouso", "Holter 24h", "MAPA 24h"]) },
];

export const projecoesRadiografia = ["AP", "PA", "Perfil", "Oblíqua", "Personalizada"];

export function todosItensImagem(): ImagemItem[] {
  const out: ImagemItem[] = [];
  for (const cat of categoriasImagem) {
    if (cat.itens) out.push(...cat.itens);
    if (cat.subgrupos) for (const s of cat.subgrupos) out.push(...s.itens);
  }
  return out;
}
export function itensDaCategoriaImagem(cat: ImagemCategoria): ImagemItem[] {
  if (cat.itens) return cat.itens;
  return cat.subgrupos?.flatMap((s) => s.itens) ?? [];
}
export function labelImagem(id: string): string | undefined {
  return todosItensImagem().find((i) => i.id === id)?.label;
}

export interface PerfilImagem { id: string; nome: string; descricao: string; itens: string[]; }
const idsPor = (labels: string[]): string[] => {
  const all = todosItensImagem();
  return labels.map((l) => all.find((i) => i.label === l)?.id).filter((v): v is string => Boolean(v));
};

export const perfisImagem: PerfilImagem[] = [
  { id: "torax-2v", nome: "Tórax 2 vistas", descricao: "PA + perfil.", itens: idsPor(["Tórax PA", "Tórax perfil"]) },
  { id: "abd-simples", nome: "Abdome simples", descricao: "Rotina abdominal.", itens: idsPor(["Abdome simples"]) },
  { id: "cardio", nome: "Cardio completo", descricao: "Eco + ECG.", itens: idsPor(["Ecocardiograma transtorácico", "ECG de repouso"]) },
];
