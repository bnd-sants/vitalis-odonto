import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Cake,
  CalendarClock,
  CalendarPlus,
  MessageCircle,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Tag,
  Users,
} from "lucide-react";
import type { PatientTagCode } from "@/shared/types/domain";
import { formatLocalDateBR, getTodayLocalDate } from "@/shared/lib/date";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { useSessionQuery } from "@/features/auth";
import { useAppointmentsQuery } from "@/features/schedule";
import { usePatientsQuery } from "@/features/patients/hooks/use-patients";
import {
  buildBirthdayWhatsAppUrl,
  buildRecallWhatsAppUrl,
  buildSchedulePrefillUrl,
  selectMonthlyBirthdays,
  selectPendingRecalls,
} from "@/features/patients/lib/patient-retention";
import { PATIENT_TAG_OPTIONS } from "@/features/patients/lib/patient-tags";
import { PatientTable } from "@/features/patients/components/PatientTable";
import { PatientTagBadge } from "@/features/patients/components/PatientTagBadge";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type PatientListTab = "todos" | "aniversariantes" | "retornos";

function resolveTabParam(value: string | null): PatientListTab {
  if (value === "aniversariantes" || value === "retornos") {
    return value;
  }
  return "todos";
}

function formatDayMonthBR(day: number, month: number): string {
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}`;
}

export function PatientListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: session } = useSessionQuery();
  const clinicName = session?.clinic.name ?? "Vitalis Odonto";

  const activeTab = resolveTabParam(searchParams.get("aba"));
  const urlQuery = searchParams.get("q") ?? "";
  const [search, setSearch] = useState(urlQuery);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [selectedTag, setSelectedTag] = useState<PatientTagCode | "all">("all");

  useEffect(() => {
    setSearch(urlQuery);
  }, [urlQuery]);

  const {
    data: patients = [],
    isLoading,
    isError,
    error,
  } = usePatientsQuery({
    search,
    includeInactive,
    tag: selectedTag,
  });

  // Base ativa sem filtro de busca/etiqueta para manter contadores reais de retenção
  const { data: activePatients = [] } = usePatientsQuery({
    includeInactive: false,
  });
  const { data: appointments = [] } = useAppointmentsQuery();

  const todayLocalDate = getTodayLocalDate();

  const monthlyBirthdays = useMemo(
    () => selectMonthlyBirthdays(activePatients, todayLocalDate),
    [activePatients, todayLocalDate],
  );

  const pendingRecalls = useMemo(
    () => selectPendingRecalls(activePatients, appointments, todayLocalDate, 6),
    [activePatients, appointments, todayLocalDate],
  );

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

  const handleTabChange = (nextTab: string) => {
    const resolved = resolveTabParam(nextTab);
    const next = new URLSearchParams(searchParams);
    if (resolved === "todos") {
      next.delete("aba");
    } else {
      next.set("aba", resolved);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-strong">Pacientes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cadastro único da clínica, etiquetas operacionais, aniversariantes e retornos pendentes.
          </p>
        </div>
        <Button asChild>
          <Link to="/pacientes/novo">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Novo Paciente
          </Link>
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="todos" className="gap-2">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Todos os Pacientes</span>
            <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-800">
              {patients.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="aniversariantes" className="gap-2">
            <Cake className="h-4 w-4" aria-hidden="true" />
            <span>Aniversariantes do Mês</span>
            <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-800">
              {monthlyBirthdays.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="retornos" className="gap-2">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>Retornos Pendentes</span>
            <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[11px] font-semibold text-warning-700">
              {pendingRecalls.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="todos" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] max-w-md flex-1">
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

              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <Select
                  value={selectedTag}
                  onValueChange={(value) => setSelectedTag(value as PatientTagCode | "all")}
                >
                  <SelectTrigger
                    aria-label="Filtrar por etiqueta"
                    className="w-[210px] bg-background"
                  >
                    <SelectValue placeholder="Todas as etiquetas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as etiquetas</SelectItem>
                    {PATIENT_TAG_OPTIONS.map((tag) => (
                      <SelectItem key={tag.code} value={tag.code}>
                        {tag.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
                search.trim() || selectedTag !== "all"
                  ? "Nenhum cadastro corresponde aos filtros informados. Tente ajustar a busca ou a etiqueta."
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
        </TabsContent>

        <TabsContent value="aniversariantes" className="space-y-4">
          {monthlyBirthdays.length === 0 ? (
            <EmptyState
              icon={Cake}
              title="Nenhum aniversariante neste mês"
              description="Pacientes ativos com data de nascimento no mês atual aparecerão aqui para envio manual de parabéns."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
              <ul className="divide-y divide-border" aria-label="Aniversariantes do mês">
                {monthlyBirthdays.map((item) => {
                  const { patient } = item;
                  const operationalPhone = getOperationalPhone(patient);
                  const usesGuardian = Boolean(patient.guardian?.phone_e164);
                  const whatsappUrl = buildBirthdayWhatsAppUrl(patient, clinicName);

                  return (
                    <li
                      key={patient.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/pacientes/${patient.id}`}
                            className="font-medium text-text-strong hover:text-primary hover:underline"
                          >
                            {patient.full_name}
                          </Link>
                          <span className="rounded-full border border-primary-100 bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-800">
                            {formatDayMonthBR(item.day, item.month)} · {item.ageTurning} anos
                          </span>
                          {item.isToday && (
                            <span className="rounded-full border border-success/30 bg-success-50 px-2.5 py-0.5 text-xs font-semibold text-success-700">
                              Aniversário hoje!
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 text-text-strong">
                            <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                            {formatPhoneBR(operationalPhone)}
                          </span>
                          {usesGuardian && patient.guardian && (
                            <span className="inline-flex items-center gap-1">
                              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                              Via responsável: {patient.guardian.full_name} (
                              {patient.guardian.relationship})
                            </span>
                          )}
                        </div>

                        {patient.tags && patient.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {patient.tags.map((tag) => (
                              <PatientTagBadge key={tag} tag={tag} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant="outline">
                          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="mr-1.5 h-4 w-4 text-success" aria-hidden />
                            Enviar parabéns (WhatsApp)
                          </a>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </TabsContent>

        <TabsContent value="retornos" className="space-y-4">
          {pendingRecalls.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nenhum retorno pendente"
              description="Pacientes ativos com retorno vencido ou há 6 meses ou mais sem nova consulta agendada aparecerão aqui."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
              <ul className="divide-y divide-border" aria-label="Retornos pendentes">
                {pendingRecalls.map((item) => {
                  const { patient } = item;
                  const operationalPhone = getOperationalPhone(patient);
                  const usesGuardian = Boolean(patient.guardian?.phone_e164);
                  const whatsappUrl = buildRecallWhatsAppUrl(patient, clinicName);
                  const scheduleUrl = buildSchedulePrefillUrl({
                    patientId: patient.id,
                    reason: "Retorno periódico",
                  });

                  return (
                    <li
                      key={patient.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/pacientes/${patient.id}`}
                            className="font-medium text-text-strong hover:text-primary hover:underline"
                          >
                            {patient.full_name}
                          </Link>
                          {item.nextRecallDate &&
                            (item.reason === "scheduled_recall" || item.reason === "both") && (
                              <span className="rounded-full border border-warning/30 bg-warning-50 px-2.5 py-0.5 text-xs font-medium text-warning-700">
                                Retorno programado: {formatLocalDateBR(item.nextRecallDate)}
                              </span>
                            )}
                          {item.lastCompletedDate &&
                            (item.reason === "inactive_since_last_visit" ||
                              item.reason === "both") && (
                              <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                                Última consulta: {formatLocalDateBR(item.lastCompletedDate)}
                              </span>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 text-text-strong">
                            <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                            {formatPhoneBR(operationalPhone)}
                          </span>
                          {usesGuardian && patient.guardian && (
                            <span className="inline-flex items-center gap-1">
                              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                              Via responsável: {patient.guardian.full_name} (
                              {patient.guardian.relationship})
                            </span>
                          )}
                        </div>

                        {patient.tags && patient.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {patient.tags.map((tag) => (
                              <PatientTagBadge key={tag} tag={tag} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant="outline">
                          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="mr-1.5 h-4 w-4 text-success" aria-hidden />
                            Lembrar no WhatsApp
                          </a>
                        </Button>
                        <Button asChild size="sm">
                          <Link to={scheduleUrl}>
                            <CalendarPlus className="mr-1.5 h-4 w-4" aria-hidden />
                            Agendar retorno
                          </Link>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
