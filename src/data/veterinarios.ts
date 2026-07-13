import type { EspecialidadeId } from "@/config/municipio";

export interface Medico {
  id: string;
  iniciais: string;
  nome: string;
  especialidadeId: EspecialidadeId;
  unidadeId: string;
  cor: string;
}

export const veterinarios: Medico[] = [
  { id: "med-rs", iniciais: "RS", nome: "Dr. Ricardo Silva", especialidadeId: "clinica-medica", unidadeId: "ubs-centro", cor: "blue" },
  { id: "med-am", iniciais: "AM", nome: "Dra. Ana Mendes", especialidadeId: "cardiologia", unidadeId: "hospital-municipal", cor: "indigo" },
  { id: "med-ms", iniciais: "MS", nome: "Dr. Marcos Souza", especialidadeId: "ortopedia", unidadeId: "hospital-municipal", cor: "amber" },
  { id: "med-cl", iniciais: "CL", nome: "Dr. Carlos Lima", especialidadeId: "dermatologia", unidadeId: "ubs-centro", cor: "emerald" },
  { id: "med-jp", iniciais: "JP", nome: "Dra. Juliana Pires", especialidadeId: "nefrologia", unidadeId: "hospital-municipal", cor: "rose" },
];
