import { useEffect, useMemo, useState, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import {
  Cake,
  CalendarClock,
  CalendarDays,
  CircleDollarSign,
  FlaskConical,
  Plus,
  Settings,
  Target,
  UserRound,
  Users,
} from "lucide-react";
import type { Patient } from "@/shared/types/domain";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { hasPermission, useSessionQuery, type AppPermission } from "@/features/auth";
import { PatientTagBadge, usePatientsQuery } from "@/features/patients";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GlobalCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface CommandNavShortcut {
  id: string;
  label: string;
  to: string;
  permission: AppPermission;
  Icon: ComponentType<{ className?: string }>;
  keywords: readonly string[];
  hint?: string;
}

const NAV_SHORTCUTS: readonly CommandNavShortcut[] = [
  {
    id: "agenda",
    label: "Ir para Agenda",
    to: "/agenda",
    permission: "schedule:view",
    Icon: CalendarDays,
    keywords: ["agenda", "horarios", "consultas", "calendario"],
    hint: "Agenda",
  },
  {
    id: "pacientes",
    label: "Listar Pacientes",
    to: "/pacientes",
    permission: "patients:read",
    Icon: Users,
    keywords: ["pacientes", "cadastro", "ficha", "lista"],
    hint: "Pacientes",
  },
  {
    id: "novo-paciente",
    label: "Cadastrar Novo Paciente",
    to: "/pacientes/novo",
    permission: "patients:write",
    Icon: Plus,
    keywords: ["novo", "cadastrar", "paciente", "criar"],
    hint: "Cadastro",
  },
  {
    id: "aniversariantes",
    label: "Aniversariantes do Mês",
    to: "/pacientes?aba=aniversariantes",
    permission: "patients:read",
    Icon: Cake,
    keywords: ["aniversariantes", "aniversario", "retencao", "parabens", "whatsapp"],
    hint: "Retenção",
  },
  {
    id: "retornos",
    label: "Retornos Pendentes",
    to: "/pacientes?aba=retornos",
    permission: "patients:read",
    Icon: CalendarClock,
    keywords: ["retornos", "recall", "revisao", "retencao", "pendentes"],
    hint: "Retenção",
  },
  {
    id: "financeiro",
    label: "Ir para Financeiro",
    to: "/financeiro",
    permission: "finance:access",
    Icon: CircleDollarSign,
    keywords: ["financeiro", "caixa", "parcelas", "receber", "pagamentos"],
    hint: "Financeiro",
  },
  {
    id: "minhas-comissoes",
    label: "Minhas Comissões",
    to: "/financeiro",
    permission: "finance:commissions_own",
    Icon: CircleDollarSign,
    keywords: ["comissoes", "repasse", "dentista", "financeiro"],
    hint: "Comissões",
  },
  {
    id: "protese",
    label: "Controle de Prótese / Laboratório",
    to: "/protese",
    permission: "prosthesis:access",
    Icon: FlaskConical,
    keywords: ["protese", "laboratorio", "coroa", "kanban", "molde"],
    hint: "Ferramentas",
  },
  {
    id: "oportunidades",
    label: "Central de Oportunidades",
    to: "/oportunidades",
    permission: "opportunities:access",
    Icon: Target,
    keywords: ["oportunidades", "crm", "orcamentos", "faltas", "retornos"],
    hint: "Ferramentas",
  },
  {
    id: "configuracoes",
    label: "Ir para Configurações",
    to: "/configuracoes",
    permission: "settings:access",
    Icon: Settings,
    keywords: ["configuracoes", "equipe", "cadeiras", "usuarios", "clinica"],
    hint: "Admin",
  },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesPatientQuery(
  patient: Patient,
  normalizedQuery: string,
  digitsQuery: string,
): boolean {
  if (!normalizedQuery) {
    return true;
  }

  const nameMatch = normalizeText(patient.full_name).includes(normalizedQuery);
  const guardianMatch = patient.guardian
    ? normalizeText(patient.guardian.full_name).includes(normalizedQuery)
    : false;
  const cpfMatch = digitsQuery.length > 0 && (patient.cpf?.includes(digitsQuery) ?? false);
  const phoneMatch =
    digitsQuery.length > 0 &&
    (patient.phone_e164.includes(digitsQuery) ||
      (patient.guardian?.phone_e164.includes(digitsQuery) ?? false));

  return nameMatch || guardianMatch || cpfMatch || phoneMatch;
}

export function GlobalCommandPalette({ open, onOpenChange }: GlobalCommandPaletteProps) {
  const navigate = useNavigate();
  const { data: session } = useSessionQuery();
  const [query, setQuery] = useState("");

  const user = session?.user;
  const canReadPatients = hasPermission(user, "patients:read");

  const { data: patients = [], isLoading: isLoadingPatients } = usePatientsQuery(
    { includeInactive: false },
    { enabled: open && canReadPatients },
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  const normalizedQuery = normalizeText(query);
  const digitsQuery = query.replace(/\D/g, "");

  const allowedShortcuts = useMemo(
    () => NAV_SHORTCUTS.filter((item) => hasPermission(user, item.permission)),
    [user],
  );

  const filteredShortcuts = useMemo(() => {
    if (!normalizedQuery) {
      return allowedShortcuts;
    }
    return allowedShortcuts.filter(
      (item) =>
        normalizeText(item.label).includes(normalizedQuery) ||
        item.keywords.some((kw) => normalizeText(kw).includes(normalizedQuery)),
    );
  }, [allowedShortcuts, normalizedQuery]);

  const filteredPatients = useMemo(() => {
    if (!canReadPatients) {
      return [];
    }
    const matches = patients.filter((patient) =>
      matchesPatientQuery(patient, normalizedQuery, digitsQuery),
    );
    return normalizedQuery ? matches.slice(0, 10) : matches.slice(0, 6);
  }, [canReadPatients, patients, normalizedQuery, digitsQuery]);

  const handleSelectDestination = (to: string) => {
    onOpenChange(false);
    setQuery("");
    navigate(to);
  };

  const hasAnyResults = filteredPatients.length > 0 || filteredShortcuts.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 shadow-lg sm:max-w-xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Busca global</DialogTitle>
          <DialogDescription>
            Busque pacientes por nome, responsável, CPF ou telefone, ou acesse atalhos de navegação.
          </DialogDescription>
        </DialogHeader>

        <Command
          shouldFilter={false}
          className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5"
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={
              canReadPatients
                ? "Buscar paciente (nome, responsável, CPF, telefone) ou módulo..."
                : "Buscar atalho de navegação..."
            }
            aria-label="Campo de busca global"
          />

          <CommandList className="max-h-[360px]">
            {isLoadingPatients && canReadPatients && (
              <div className="px-4 py-3 text-xs text-muted-foreground">
                Carregando pacientes da clínica...
              </div>
            )}

            {!isLoadingPatients && !hasAnyResults && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Nenhum resultado encontrado{query.trim() ? ` para "${query.trim()}"` : ""}.
              </div>
            )}

            {canReadPatients && filteredPatients.length > 0 && (
              <CommandGroup heading={`Pacientes (${filteredPatients.length})`}>
                {filteredPatients.map((patient) => {
                  const operationalPhone = getOperationalPhone(patient);
                  return (
                    <CommandItem
                      key={patient.id}
                      value={`patient-${patient.id}`}
                      onSelect={() => handleSelectDestination(`/pacientes/${patient.id}`)}
                      className="flex cursor-pointer items-center justify-between gap-3"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserRound className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-text-strong">
                            {patient.full_name}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {formatPhoneBR(operationalPhone)}
                            {patient.cpf ? ` · CPF ${formatCPF(patient.cpf)}` : ""}
                            {patient.guardian ? ` · Resp.: ${patient.guardian.full_name}` : ""}
                          </div>
                        </div>
                      </div>
                      {patient.tags && patient.tags.length > 0 && (
                        <div className="hidden shrink-0 items-center gap-1 sm:flex">
                          {patient.tags.slice(0, 2).map((tag) => (
                            <PatientTagBadge key={tag} tag={tag} />
                          ))}
                        </div>
                      )}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}

            {canReadPatients && filteredPatients.length > 0 && filteredShortcuts.length > 0 && (
              <CommandSeparator />
            )}

            {filteredShortcuts.length > 0 && (
              <CommandGroup heading="Navegação rápida">
                {filteredShortcuts.map((shortcut) => (
                  <CommandItem
                    key={shortcut.id}
                    value={`nav-${shortcut.id}`}
                    onSelect={() => handleSelectDestination(shortcut.to)}
                    className="cursor-pointer"
                  >
                    <shortcut.Icon
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span>{shortcut.label}</span>
                    {shortcut.hint && <CommandShortcut>{shortcut.hint}</CommandShortcut>}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
