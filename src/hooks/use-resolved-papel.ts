import { useLocation } from "@tanstack/react-router";
import { useVitalisStore, type Papel } from "@/data/store";

export function useResolvedPapel(): Papel {
  const { pathname } = useLocation();
  const { papel } = useVitalisStore();
  const isPainel = pathname.startsWith("/painel");
  if (!isPainel) return "paciente";
  if (papel === "paciente") return "recepcao";
  return papel;
}
