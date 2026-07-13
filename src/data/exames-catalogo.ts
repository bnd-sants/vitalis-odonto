export interface ExameItem { id: string; label: string; desc?: string; }
export interface ExameCategoria { id: string; nome: string; subgrupos?: { nome: string; itens: ExameItem[] }[]; itens?: ExameItem[]; }

const mk = (prefix: string, list: [string, string?][]): ExameItem[] =>
  list.map(([label, desc]) => ({
    id: `${prefix}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`,
    label, desc,
  }));

export const categoriasExames: ExameCategoria[] = [
  {
    id: "hematologia", nome: "Hematologia",
    itens: mk("hem", [
      ["Hemograma completo", "Séries vermelha, branca e plaquetária."],
      ["Reticulócitos"], ["VHS"], ["Tipagem sanguínea"], ["Crossmatch"],
    ]),
  },
  {
    id: "bioquimica", nome: "Bioquímica",
    subgrupos: [
      { nome: "Função Renal", itens: mk("bq-renal", [["Ureia"], ["Creatinina"], ["TFG estimada"], ["Ácido úrico"]]) },
      { nome: "Função Hepática", itens: mk("bq-hep", [["ALT (TGP)"], ["AST (TGO)"], ["Fosfatase Alcalina"], ["GGT"], ["Bilirrubinas"], ["Albumina"]]) },
      { nome: "Metabolismo", itens: mk("bq-met", [["Glicose"], ["Hemoglobina glicada"], ["Colesterol total"], ["HDL"], ["LDL"], ["Triglicerídeos"]]) },
      { nome: "Eletrólitos", itens: mk("bq-ele", [["Sódio"], ["Potássio"], ["Cloro"], ["Cálcio"], ["Magnésio"]]) },
      { nome: "Cardíacos", itens: mk("bq-card", [["Troponina I"], ["NT-proBNP"], ["CK-MB"]]) },
    ],
  },
  { id: "endocrinologia", nome: "Endocrinologia", itens: mk("endo", [["TSH"], ["T4 Livre"], ["Cortisol"], ["Insulina"], ["PSA"]]) },
  { id: "coagulacao", nome: "Coagulação", itens: mk("coag", [["TP/INR"], ["TTPA"], ["D-Dímero"]]) },
  { id: "inflamacao", nome: "Inflamação", itens: mk("infl", [["PCR"], ["VHS"], ["Procalcitonina"]]) },
  { id: "urinalise", nome: "Urinálise", itens: mk("uri", [["EAS (Urina I)"], ["Urocultura"], ["Antibiograma"]]) },
  { id: "sorologias", nome: "Sorologias", itens: mk("sor", [["HIV"], ["Sífilis"], ["Hepatite B"], ["Hepatite C"], ["Dengue IgM/IgG"]]) },
  { id: "gasometria", nome: "Gasometria", itens: mk("gas", [["Gasometria arterial"], ["Gasometria venosa"], ["Lactato"]]) },
];

export function todosItens(): ExameItem[] {
  const out: ExameItem[] = [];
  for (const cat of categoriasExames) {
    if (cat.itens) out.push(...cat.itens);
    if (cat.subgrupos) for (const s of cat.subgrupos) out.push(...s.itens);
  }
  return out;
}
export function itensDaCategoria(cat: ExameCategoria): ExameItem[] {
  if (cat.itens) return cat.itens;
  return cat.subgrupos?.flatMap((s) => s.itens) ?? [];
}
export function labelExame(id: string): string { return todosItens().find((i) => i.id === id)?.label ?? id; }

export interface PerfilFavorito { id: string; nome: string; descricao: string; itens: string[]; }
const idsPor = (labels: string[]): string[] => {
  const all = todosItens();
  return labels.map((l) => all.find((i) => i.label === l)?.id).filter((v): v is string => Boolean(v));
};

export const perfisFavoritos: PerfilFavorito[] = [
  { id: "checkup", nome: "Check-up Adulto", descricao: "Rotina anual.",
    itens: idsPor(["Hemograma completo", "Glicose", "Colesterol total", "Ureia", "Creatinina", "TSH", "EAS (Urina I)"]) },
  { id: "pre-op", nome: "Pré-operatório", descricao: "Risco cirúrgico.",
    itens: idsPor(["Hemograma completo", "Glicose", "Ureia", "Creatinina", "TP/INR", "TTPA"]) },
  { id: "emergencia", nome: "Emergência", descricao: "Painel rápido paciente crítico.",
    itens: idsPor(["Hemograma completo", "Glicose", "Lactato", "Ureia", "Creatinina", "Sódio", "Potássio", "Gasometria arterial"]) },
];
