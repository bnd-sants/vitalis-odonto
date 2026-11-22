import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search, Users } from "lucide-react";
import { usePatientsQuery } from "@/features/patients/hooks/use-patients";
import { PatientTable } from "@/features/patients/components/PatientTable";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function PatientListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const [search, setSearch] = useState(initialQuery);
  const [includeInactive, setIncludeInactive] = useState(false);

  const {
    data: patients = [],
    isLoading,
    isError,
    error,
  } = usePatientsQuery({
    search,
    includeInactive,
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) {
      next.set("q", value);
    } else {
      next.delete("q");
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-strong">Pacientes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cadastro único da clínica, busca por nome/CPF/telefone e vínculo de responsável.
          </p>
        </div>
        <Button asChild>
          <Link to="/pacientes/novo">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Novo Paciente
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Buscar por nome, responsável, CPF ou telefone..."
            aria-label="Buscar pacientes"
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <Switch
            id="include-inactive-patients"
            checked={includeInactive}
            onCheckedChange={setIncludeInactive}
          />
          <Label htmlFor="include-inactive-patients" className="cursor-pointer text-sm">
            Mostrar inativos
          </Label>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          Carregando pacientes...
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive-50 p-4 text-sm text-destructive-700">
          {error instanceof Error ? error.message : "Erro ao carregar lista de pacientes."}
        </div>
      ) : patients.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhum paciente encontrado"
          description={
            search.trim()
              ? "Nenhum cadastro corresponde aos termos informados. Tente outro nome, CPF ou telefone."
              : "Cadastre o primeiro paciente da clínica para iniciar atendimentos."
          }
          action={
            <Button asChild>
              <Link to="/pacientes/novo">
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Cadastrar Paciente
              </Link>
            </Button>
          }
        />
      ) : (
        <PatientTable patients={patients} />
      )}
    </div>
  );
}
