import { useState, type FormEvent } from "react";
import { AlertTriangle, Armchair, Edit2, Plus, ShieldCheck, Sparkles, Users } from "lucide-react";
import type { Chair, User, UserRole } from "@/shared/types/domain";
import {
  IS_PRODUCTION_BACKEND_READY,
  PRODUCTION_GO_LIVE_BLOCKERS,
  REPOSITORY_MODE,
} from "@/shared/api/client";
import {
  ALLOWED_CHAIR_TURNOVER_MINUTES,
  MAX_ACTIVE_CHAIRS_V1,
  MIN_ACTIVE_CHAIRS_V1,
} from "@/shared/api/demo-directory-store";
import { StatusPill } from "@/shared/components/StatusPill";
import { hasPermission, ROLE_LABELS, useSessionQuery } from "@/features/auth";
import {
  useCreateChairMutation,
  useCreateSettingsUserMutation,
  useSettingsChairsQuery,
  useSettingsUsersQuery,
  useUpdateChairMutation,
  useUpdateSettingsUserMutation,
} from "@/features/settings/hooks/use-settings";
import {
  chairInputSchema,
  formatBpsToPercent,
  formatBpsToPercentInput,
  parsePercentToBps,
  userWriteInputSchema,
} from "@/features/settings/schemas/settings.schema";
import { ProcedureCatalogTab } from "@/features/settings/components/ProcedureCatalogTab";
import { FinancePolicyTab } from "@/features/settings/components/FinancePolicyTab";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const AVAILABLE_ROLES: readonly UserRole[] = ["dentista", "recepcionista", "gestor"];

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function SettingsPage() {
  const { data: session } = useSessionQuery();
  const canManageSettings = hasPermission(session?.user, "settings:access");

  const usersQuery = useSettingsUsersQuery();
  const chairsQuery = useSettingsChairsQuery();
  const createChair = useCreateChairMutation();
  const updateChair = useUpdateChairMutation();
  const createUser = useCreateSettingsUserMutation();
  const updateUser = useUpdateSettingsUserMutation();

  const [chairErrorBanner, setChairErrorBanner] = useState<string | null>(null);
  const [userErrorBanner, setUserErrorBanner] = useState<string | null>(null);

  const [chairDialogOpen, setChairDialogOpen] = useState(false);
  const [editingChair, setEditingChair] = useState<Chair | null>(null);
  const [chairName, setChairName] = useState("");
  const [chairActive, setChairActive] = useState(true);
  const [chairTurnoverMinutes, setChairTurnoverMinutes] = useState<number>(0);
  const [chairFormError, setChairFormError] = useState<string | null>(null);

  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userFullName, setUserFullName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userRoles, setUserRoles] = useState<UserRole[]>(["recepcionista"]);
  const [userCro, setUserCro] = useState("");
  const [userCommissionPercent, setUserCommissionPercent] = useState("0");
  const [userActive, setUserActive] = useState(true);
  const [userFormError, setUserFormError] = useState<string | null>(null);

  if (!canManageSettings) {
    return (
      <section className="mx-auto max-w-3xl space-y-4">
        <Card className="border-amber-200 bg-amber-50/70">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-950">
              <ShieldCheck className="h-5 w-5" />
              Acesso restrito ao Gestor
            </CardTitle>
            <CardDescription className="text-amber-900">
              Apenas usuários com perfil Gestor ativo podem visualizar ou alterar cadeiras e equipe
              em Configurações.
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    );
  }

  const chairs = chairsQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const activeChairsCount = chairs.filter((chair) => chair.active).length;

  function openNewChairDialog() {
    setEditingChair(null);
    setChairName("");
    setChairActive(true);
    setChairTurnoverMinutes(0);
    setChairFormError(null);
    setChairDialogOpen(true);
  }

  function openEditChairDialog(chair: Chair) {
    setEditingChair(chair);
    setChairName(chair.name);
    setChairActive(chair.active);
    setChairTurnoverMinutes(chair.turnover_minutes ?? 0);
    setChairFormError(null);
    setChairDialogOpen(true);
  }

  async function handleSaveChair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChairFormError(null);

    const parsed = chairInputSchema.safeParse({
      name: chairName,
      active: chairActive,
      turnover_minutes: chairTurnoverMinutes,
    });
    if (!parsed.success) {
      setChairFormError(parsed.error.issues[0]?.message ?? "Dados da cadeira inválidos.");
      return;
    }

    try {
      if (editingChair) {
        await updateChair.mutateAsync({ chairId: editingChair.id, input: parsed.data });
      } else {
        await createChair.mutateAsync(parsed.data);
      }
      setChairErrorBanner(null);
      setChairDialogOpen(false);
    } catch (error) {
      setChairFormError(extractErrorMessage(error, "Não foi possível salvar a cadeira."));
    }
  }

  async function handleToggleChairActive(chair: Chair) {
    setChairErrorBanner(null);
    try {
      await updateChair.mutateAsync({
        chairId: chair.id,
        input: {
          name: chair.name,
          active: !chair.active,
          turnover_minutes: chair.turnover_minutes ?? 0,
        },
      });
    } catch (error) {
      setChairErrorBanner(
        extractErrorMessage(error, "Não foi possível atualizar o status da cadeira."),
      );
    }
  }

  function openNewUserDialog() {
    setEditingUser(null);
    setUserFullName("");
    setUserEmail("");
    setUserRoles(["recepcionista"]);
    setUserCro("");
    setUserCommissionPercent("0");
    setUserActive(true);
    setUserFormError(null);
    setUserDialogOpen(true);
  }

  function openEditUserDialog(member: User) {
    setEditingUser(member);
    setUserFullName(member.full_name);
    setUserEmail(member.email);
    setUserRoles([...member.roles]);
    setUserCro(member.cro ?? "");
    setUserCommissionPercent(formatBpsToPercentInput(member.commission_rate_bps ?? 0));
    setUserActive(member.active);
    setUserFormError(null);
    setUserDialogOpen(true);
  }

  function toggleRole(role: UserRole, checked: boolean) {
    setUserRoles((prev) => {
      if (checked) {
        return prev.includes(role) ? prev : [...prev, role];
      }
      return prev.filter((item) => item !== role);
    });
  }

  async function handleSaveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUserFormError(null);

    const isDentist = userRoles.includes("dentista");
    let commissionRateBps = 0;
    if (isDentist) {
      const parsedBps = parsePercentToBps(userCommissionPercent.trim() || "0");
      if (parsedBps === null) {
        setUserFormError(
          "Informe um percentual de comissão válido entre 0% e 100% (ex.: 40 ou 35,5).",
        );
        return;
      }
      commissionRateBps = parsedBps;
    }

    const input = {
      full_name: userFullName,
      email: userEmail,
      roles: userRoles,
      cro: isDentist ? userCro : undefined,
      commission_rate_bps: commissionRateBps,
      active: userActive,
    };

    const parsed = userWriteInputSchema.safeParse(input);
    if (!parsed.success) {
      setUserFormError(parsed.error.issues[0]?.message ?? "Dados do usuário inválidos.");
      return;
    }

    try {
      if (editingUser) {
        await updateUser.mutateAsync({ userId: editingUser.id, input: parsed.data });
      } else {
        await createUser.mutateAsync(parsed.data);
      }
      setUserErrorBanner(null);
      setUserDialogOpen(false);
    } catch (error) {
      setUserFormError(extractErrorMessage(error, "Não foi possível salvar o usuário."));
    }
  }

  async function handleToggleUserActive(member: User) {
    setUserErrorBanner(null);
    try {
      await updateUser.mutateAsync({
        userId: member.id,
        input: {
          full_name: member.full_name,
          email: member.email,
          roles: member.roles,
          cro: member.cro,
          commission_rate_bps: member.commission_rate_bps ?? 0,
          active: !member.active,
        },
      });
    } catch (error) {
      setUserErrorBanner(
        extractErrorMessage(error, "Não foi possível atualizar o status do usuário."),
      );
    }
  }

  const showCroField = userRoles.includes("dentista");

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Configurações da Clínica
          </h1>
          <p className="text-sm text-slate-600">
            {session?.clinic.name ?? "Vitalis Odonto"} · Fuso horário{" "}
            {session?.clinic.timezone ?? "America/Sao_Paulo"} · Modo{" "}
            <span className="font-mono text-xs font-medium">{REPOSITORY_MODE}</span>
          </p>
        </div>
      </header>

      <Tabs defaultValue="team-chairs" className="space-y-6">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="team-chairs">Cadeiras &amp; Equipe</TabsTrigger>
          <TabsTrigger value="catalog">Catálogo de Procedimentos</TabsTrigger>
          <TabsTrigger value="finance-policy">Política Financeira &amp; Taxas</TabsTrigger>
        </TabsList>

        <TabsContent value="team-chairs" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Armchair className="h-5 w-5 text-primary" />
                    Cadeiras Odontológicas
                  </CardTitle>
                  <CardDescription>
                    Operação v1: entre {MIN_ACTIVE_CHAIRS_V1} e {MAX_ACTIVE_CHAIRS_V1} cadeiras
                    ativas ({activeChairsCount}/{MAX_ACTIVE_CHAIRS_V1} ativas no momento). Sem
                    exclusão física.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" onClick={openNewChairDialog}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Nova cadeira
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {chairErrorBanner ? (
                  <div
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                  >
                    {chairErrorBanner}
                  </div>
                ) : null}

                {chairsQuery.isLoading ? (
                  <p className="text-sm text-slate-500">Carregando cadeiras...</p>
                ) : chairs.length === 0 ? (
                  <p className="text-sm text-slate-500">Nenhuma cadeira cadastrada.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    {chairs.map((chair) => (
                      <li
                        key={chair.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-medium text-slate-900">{chair.name}</span>
                            <StatusPill status={chair.active ? "ativo" : "inativo"} />
                          </div>
                          <p className="flex items-center gap-1 text-xs text-slate-600">
                            <Sparkles className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                            <span>
                              Higienização:{" "}
                              {chair.turnover_minutes && chair.turnover_minutes > 0
                                ? `${chair.turnover_minutes} min`
                                : "0 min (sem intervalo)"}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Editar ${chair.name}`}
                            onClick={() => openEditChairDialog(chair)}
                          >
                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`${chair.active ? "Desativar" : "Reativar"} ${chair.name}`}
                            disabled={updateChair.isPending}
                            onClick={() => void handleToggleChairActive(chair)}
                          >
                            {chair.active ? "Desativar" : "Reativar"}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Users className="h-5 w-5 text-primary" />
                    Equipe e Perfis de Acesso
                  </CardTitle>
                  <CardDescription>
                    Dentistas ativos exigem CRO válido. Mantenha ao menos um Gestor ativo na
                    clínica.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" onClick={openNewUserDialog}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Novo membro
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {userErrorBanner ? (
                  <div
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                  >
                    {userErrorBanner}
                  </div>
                ) : null}

                {usersQuery.isLoading ? (
                  <p className="text-sm text-slate-500">Carregando equipe...</p>
                ) : users.length === 0 ? (
                  <p className="text-sm text-slate-500">Nenhum membro cadastrado.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    {users.map((member) => (
                      <li
                        key={member.id}
                        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-900">{member.full_name}</span>
                            <StatusPill status={member.active ? "ativo" : "inativo"} />
                          </div>
                          <p className="text-xs text-slate-600">
                            {member.email}
                            {member.cro ? ` · ${member.cro}` : ""}
                            {member.roles.includes("dentista")
                              ? ` · Comissão: ${formatBpsToPercent(member.commission_rate_bps ?? 0)}`
                              : ""}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {member.roles.map((role) => (
                              <span
                                key={role}
                                className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                              >
                                {ROLE_LABELS[role]}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Editar ${member.full_name}`}
                            onClick={() => openEditUserDialog(member)}
                          >
                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`${member.active ? "Desativar" : "Reativar"} ${member.full_name}`}
                            disabled={updateUser.isPending}
                            onClick={() => void handleToggleUserActive(member)}
                          >
                            {member.active ? "Desativar" : "Reativar"}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-amber-200 bg-amber-50/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-amber-950">
                <AlertTriangle className="h-4 w-4" />
                Ambiente de Demonstração — Bloqueadores para Produção
              </CardTitle>
              <CardDescription className="text-amber-900">
                Status para go-live:{" "}
                <strong>
                  {IS_PRODUCTION_BACKEND_READY
                    ? "Pronto"
                    : "DEMO (bloqueado para implantação em produção)"}
                </strong>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1 pl-5 text-sm text-amber-950">
                {PRODUCTION_GO_LIVE_BLOCKERS.map((blocker) => (
                  <li key={blocker}>{blocker}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="catalog">
          <ProcedureCatalogTab />
        </TabsContent>

        <TabsContent value="finance-policy">
          <FinancePolicyTab />
        </TabsContent>
      </Tabs>

      <Dialog open={chairDialogOpen} onOpenChange={setChairDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingChair ? "Editar cadeira" : "Nova cadeira"}</DialogTitle>
            <DialogDescription>
              Cadastre ou atualize a disponibilidade da cadeira odontológica na agenda da clínica.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleSaveChair(event)} className="space-y-4">
            {chairFormError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {chairFormError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="chair-name">Nome da cadeira</Label>
              <Input
                id="chair-name"
                value={chairName}
                onChange={(event) => setChairName(event.target.value)}
                placeholder="Ex.: Consultório 3"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chair-turnover">Tempo de higienização (turnover)</Label>
              <Select
                value={String(chairTurnoverMinutes)}
                onValueChange={(value) => setChairTurnoverMinutes(Number(value))}
              >
                <SelectTrigger id="chair-turnover">
                  <SelectValue placeholder="Selecione o tempo de higienização" />
                </SelectTrigger>
                <SelectContent>
                  {ALLOWED_CHAIR_TURNOVER_MINUTES.map((minutes) => (
                    <SelectItem key={minutes} value={String(minutes)}>
                      {minutes === 0 ? "0 min (sem intervalo)" : `${minutes} min`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-600">
                Intervalo exclusivo da cadeira para esterilização após cada consulta; o dentista
                permanece livre para atender em outra cadeira.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="chair-active"
                checked={chairActive}
                onCheckedChange={(checked) => setChairActive(checked === true)}
              />
              <Label htmlFor="chair-active" className="cursor-pointer font-normal">
                Cadeira ativa na agenda
              </Label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChairDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createChair.isPending || updateChair.isPending}>
                Salvar cadeira
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingUser ? "Editar membro da equipe" : "Novo membro da equipe"}
            </DialogTitle>
            <DialogDescription>
              Defina dados cadastrais, perfis de acesso e registro CRO quando aplicável.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleSaveUser(event)} className="space-y-4">
            {userFormError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {userFormError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="user-full-name">Nome completo</Label>
              <Input
                id="user-full-name"
                value={userFullName}
                onChange={(event) => setUserFullName(event.target.value)}
                placeholder="Ex.: Dr. Marcos Souza"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-email">E-mail</Label>
              <Input
                id="user-email"
                type="email"
                value={userEmail}
                onChange={(event) => setUserEmail(event.target.value)}
                placeholder="marcos@vitalisodonto.demo"
              />
            </div>

            <fieldset className="space-y-2 rounded-md border border-slate-200 p-3">
              <legend className="px-1 text-sm font-medium text-slate-900">Perfis de acesso</legend>
              <div className="flex flex-wrap gap-4">
                {AVAILABLE_ROLES.map((role) => {
                  const checkboxId = `user-role-${role}`;
                  const checked = userRoles.includes(role);
                  return (
                    <div key={role} className="flex items-center gap-2">
                      <Checkbox
                        id={checkboxId}
                        checked={checked}
                        onCheckedChange={(value) => toggleRole(role, value === true)}
                      />
                      <Label htmlFor={checkboxId} className="cursor-pointer font-normal">
                        {ROLE_LABELS[role]}
                      </Label>
                    </div>
                  );
                })}
              </div>
            </fieldset>

            {showCroField ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="user-cro">CRO</Label>
                  <Input
                    id="user-cro"
                    value={userCro}
                    onChange={(event) => setUserCro(event.target.value)}
                    placeholder="Ex.: CRO-PA 4120"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-commission-pct">Comissão padrão (%)</Label>
                  <Input
                    id="user-commission-pct"
                    inputMode="decimal"
                    value={userCommissionPercent}
                    onChange={(event) => setUserCommissionPercent(event.target.value)}
                    placeholder="Ex.: 40"
                  />
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              <Checkbox
                id="user-active"
                checked={userActive}
                onCheckedChange={(checked) => setUserActive(checked === true)}
              />
              <Label htmlFor="user-active" className="cursor-pointer font-normal">
                Usuário ativo
              </Label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUserDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createUser.isPending || updateUser.isPending}>
                Salvar usuário
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
