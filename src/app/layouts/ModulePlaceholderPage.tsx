import { Link } from "react-router-dom";
import { Construction } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  stageLabel: string;
}

export function ModulePlaceholderPage({
  title,
  description,
  stageLabel,
}: ModulePlaceholderPageProps) {
  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <div className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800">
          <Construction className="h-3.5 w-3.5" aria-hidden="true" />
          {stageLabel}
        </div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm text-muted-foreground">
        <span>Módulo reservado para as próximas etapas da migração Vitalis Odonto.</span>
        <Button asChild variant="outline" size="sm">
          <Link to="/pacientes">Ir para Pacientes</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
