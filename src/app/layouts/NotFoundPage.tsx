import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">404</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-text-strong">
        Página não encontrada
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        A rota solicitada não existe ou não faz parte desta etapa do Vitalis Odonto.
      </p>
      <Button asChild className="mt-5">
        <Link to="/pacientes">Voltar para Pacientes</Link>
      </Button>
    </div>
  );
}
