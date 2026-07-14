import { useNavigate } from "@tanstack/react-router";
import { useVitalisStore, type Papel } from "@/data/store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, User, ClipboardList, Stethoscope, Check } from "lucide-react";
import { useResolvedPapel } from "@/hooks/use-resolved-papel";

const opcoes: { id: Papel; label: string; descricao: string; destino: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "paciente", label: "Paciente", descricao: "Portal público de triagem e agendamento", destino: "/", Icon: User },
  { id: "recepcao", label: "Recepção", descricao: "Painel de recepção e fluxo de atendimento", destino: "/painel", Icon: ClipboardList },
  { id: "medico", label: "Médico", descricao: "Painel clínico, prontuários e validação", destino: "/painel", Icon: Stethoscope },
];

export function RoleSwitcher() {
  const navigate = useNavigate();
  const setPapel = useVitalisStore((s) => s.setPapel);
  const atual = useResolvedPapel();
  const opcaoAtual = opcoes.find((o) => o.id === atual) ?? opcoes[0];

  const trocar = (op: (typeof opcoes)[number]) => {
    setPapel(op.id);
    navigate({ to: op.destino });
  };

  return (
    <div className="hidden items-center gap-2 lg:flex">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-soft">Protótipo</span>
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-strong hover:bg-muted">
          <opcaoAtual.Icon className="h-3.5 w-3.5 text-primary" />
          {opcaoAtual.label}
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-text-soft">
            Fluxos do protótipo
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {opcoes.map((op) => {
            const ativa = op.id === atual;
            return (
              <DropdownMenuItem
                key={op.id}
                onSelect={() => trocar(op)}
                className="flex cursor-pointer items-start gap-3 py-2.5"
              >
                <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-full bg-primary-50 text-primary">
                  <op.Icon className="h-4 w-4" />
                </span>
                <span className="flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-text-strong">
                    {op.label}
                    {ativa && <Check className="h-3.5 w-3.5 text-primary" />}
                  </span>
                  <span className="block text-xs text-muted-foreground">{op.descricao}</span>
                </span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}