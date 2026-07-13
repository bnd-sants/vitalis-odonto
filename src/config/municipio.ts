// Configuração do município. Trocar este arquivo licencia
// o Vitalis para outra prefeitura sem alterar layout.

export type EspecialidadeId =
  | "clinica-medica"
  | "traumatologia"
  | "cardiologia"
  | "nefrologia"
  | "oncologia"
  | "endocrinologia"
  | "ortopedia"
  | "dermatologia";

export interface EspecialidadeConfig {
  id: EspecialidadeId;
  nome: string;
  ativa: boolean;
}

export interface UnidadeConfig {
  id: string;
  nome: string;
  tipo: "ubs" | "hospital" | "movel";
  endereco: string;
  lat: number;
  lng: number;
  servicos: string[];
  atendimento24h: boolean;
  telefone?: string;
}

export interface MunicipioConfig {
  nomeRede: string;
  cidade: string;
  uf: string;
  prefeitura: string;
  especialidades: EspecialidadeConfig[];
  unidades: UnidadeConfig[];
  capacidade: { triagensPorDia: number; consultasPorDia: number };
}

export const municipio: MunicipioConfig = {
  nomeRede: "Vitalis Belém",
  cidade: "Belém",
  uf: "PA",
  prefeitura: "Prefeitura Municipal de Belém",
  especialidades: [
    { id: "clinica-medica", nome: "Clínica Médica", ativa: true },
    { id: "traumatologia", nome: "Traumatologia", ativa: true },
    { id: "cardiologia", nome: "Cardiologia", ativa: true },
    { id: "nefrologia", nome: "Nefrologia", ativa: true },
    { id: "oncologia", nome: "Oncologia", ativa: true },
    { id: "endocrinologia", nome: "Endocrinologia", ativa: true },
    { id: "ortopedia", nome: "Ortopedia", ativa: true },
    { id: "dermatologia", nome: "Dermatologia", ativa: true },
  ],
  unidades: [
    {
      id: "ubs-centro",
      nome: "UBS Municipal Centro",
      tipo: "ubs",
      endereco: "Av. Marques de Herval, 276 - Pedreira, Belém, PA",
      lat: -1.4498, lng: -48.4751,
      servicos: ["Consulta", "Vacinação", "Curativos", "Triagem"],
      atendimento24h: false,
      telefone: "(91) 3000 0001",
    },
    {
      id: "hospital-municipal",
      nome: "Hospital Municipal Vitalis",
      tipo: "hospital",
      endereco: "Av. José Bonifácio, 578 - Fátima, Belém - PA, Brasil",
      lat: -1.4486, lng: -48.4689,
      servicos: ["Pronto-Socorro 24h", "Internação", "Cirurgia", "Imagem", "Laboratório"],
      atendimento24h: true,
      telefone: "(91) 3000 0002",
    },
    {
      id: "upa-icoaraci",
      nome: "UPA Icoaraci",
      tipo: "hospital",
      endereco: "Estrada de Icoaraci, s/n - Icoaraci, Belém - PA",
      lat: -1.3016, lng: -48.4750,
      servicos: ["Pronto-Socorro 24h", "Observação", "Imagem básica"],
      atendimento24h: true,
      telefone: "(91) 3000 0003",
    },
    {
      id: "ubs-umarizal",
      nome: "UBS Umarizal",
      tipo: "ubs",
      endereco: "Av. Governador José Malcher, 1200 - Umarizal, Belém - PA",
      lat: -1.4443, lng: -48.4826,
      servicos: ["Consulta", "Pré-natal", "Vacinação"],
      atendimento24h: false,
      telefone: "(91) 3000 0004",
    },
  ],
  capacidade: { triagensPorDia: 320, consultasPorDia: 180 },
};

export const especialidadesAtivas = () => municipio.especialidades.filter((e) => e.ativa);
export const unidade24h = () => municipio.unidades.find((u) => u.atendimento24h) ?? municipio.unidades[0];
export const nomeEspecialidade = (id: EspecialidadeId): string =>
  municipio.especialidades.find((e) => e.id === id)?.nome ?? id;
