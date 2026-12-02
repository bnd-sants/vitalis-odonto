import { useEffect, useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  FlaskConical,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Target,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/shared/stores/ui.store";
import {
  DEMO_USERS,
  ROLE_LABELS,
  hasPermission,
  useLogoutMutation,
  useSessionQuery,
  useSwitchDemoUserMutation,
  type AppPermission,
} from "@/features/auth";
import { GlobalCommandPalette } from "@/app/layouts/GlobalCommandPalette";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

interface NavItem {
  to: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  permission: AppPermission;
  badgeText?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    to: "/agenda",
    label: "Agenda",
    Icon: CalendarDays,
    permission: "schedule:view",
  },
  {
    to: "/pacientes",
    label: "Pacientes",
    Icon: Users,
    permission: "patients:read",
  },
  {
    to: "/financeiro",
    label: "Financeiro",
    Icon: CircleDollarSign,
    permission: "finance:access",
  },
  {
    to: "/configuracoes",
    label: "Configurações",
    Icon: Settings,
    permission: "settings:access",
  },
];

const TOOL_NAV_ITEMS: NavItem[] = [
  {
    to: "/protese",
    label: "Prótese / Lab",
    Icon: FlaskConical,
    permission: "prosthesis:access",
  },
  {
    to: "/oportunidades",
    label: "Oportunidades",
    Icon: Target,
    permission: "opportunities:access",
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "VO";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppLayout() {
  const navigate = useNavigate();
  const { data: session } = useSessionQuery();
  const logoutMutation = useLogoutMutation();
  const switchDemoMutation = useSwitchDemoUserMutation();
  const { mobileNavOpen, setMobileNavOpen } = useUiStore();
  const [commandOpen, setCommandOpen] = useState(false);

  const user = session?.user;
  const baseVisibleItems = NAV_ITEMS.filter((item) => hasPermission(user, item.permission));
  const visibleItems: NavItem[] =
    !hasPermission(user, "finance:access") && hasPermission(user, "finance:commissions_own")
      ? [
          ...baseVisibleItems,
          {
            to: "/financeiro",
            label: "Minhas Comissões",
            Icon: CircleDollarSign,
            permission: "finance:commissions_own",
          },
        ]
      : baseVisibleItems;
  const visibleToolItems = TOOL_NAV_ITEMS.filter((item) => hasPermission(user, item.permission));

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate("/login", { replace: true });
  };

  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border/60 px-5 py-5">
        <Link to="/pacientes" onClick={onNavigate} className="flex items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}vitalis-logo.svg`}
            alt="Vitalis Odonto"
            className="h-10 w-10 object-contain"
          />
          <div>
            <span className="block font-display text-lg font-bold leading-none text-text-strong">
              Vitalis Odonto
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-muted-foreground">
              {session?.clinic.name ?? "Clínica"}
            </span>
          </div>
        </Link>
      </div>

      <div className="px-3 pt-4 pb-2">
        <Button asChild className="w-full justify-center" onClick={onNavigate}>
          <Link to="/pacientes/novo">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Novo Paciente
          </Link>
        </Button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Navegação principal">
        <ul className="flex flex-col gap-1">
          {visibleItems.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary-50 text-primary-800"
                      : "text-muted-foreground hover:bg-muted hover:text-text-strong",
                  )
                }
              >
                <span className="inline-flex items-center gap-2.5">
                  <item.Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.badgeText && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {item.badgeText}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>

        {visibleToolItems.length > 0 && (
          <div className="mt-5 border-t border-border/60 pt-4">
            <span className="mb-1.5 block px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Ferramentas
            </span>
            <ul className="flex flex-col gap-1">
              {visibleToolItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary-50 text-primary-800"
                          : "text-muted-foreground hover:bg-muted hover:text-text-strong",
                      )
                    }
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <item.Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      <div className="border-t border-border p-3">
        <div className="mb-2 rounded-lg bg-primary-50/70 px-3 py-2 text-[11px] text-primary-800">
          <strong className="block font-semibold">Modo DEMO (em memória)</strong>
          Go-live bloqueado sem Auth + API + backup + HTTPS.
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-text-strong"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sair
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-border bg-sidebar lg:block">
        <SidebarContent />
      </aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Menu de navegação</SheetTitle>
          </SheetHeader>
          <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur md:px-6">
          <div className="flex flex-1 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Abrir busca global (Ctrl+K)"
              className="flex max-w-md flex-1 cursor-pointer items-center justify-between gap-2 rounded-full border border-border bg-background px-3.5 py-2 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-text-strong"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">Buscar paciente por nome, CPF ou telefone...</span>
              </span>
              <kbd className="hidden shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground sm:inline-block">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-strong hover:bg-muted"
                  >
                    <span className="hidden sm:inline">{user.full_name}</span>
                    <span className="rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-semibold text-primary-800">
                      {user.roles.map((r) => ROLE_LABELS[r]).join(" + ")}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Alternar usuário demo (RBAC)
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {DEMO_USERS.map((demoUser) => (
                    <DropdownMenuItem
                      key={demoUser.id}
                      onSelect={() => switchDemoMutation.mutate(demoUser.id)}
                      className="flex cursor-pointer flex-col items-start gap-0.5 py-2"
                    >
                      <span className="text-sm font-medium text-text-strong">
                        {demoUser.full_name}
                        {demoUser.id === user.id ? " (atual)" : ""}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {demoUser.roles.map((r) => ROLE_LABELS[r]).join(" + ")}
                        {demoUser.cro ? ` · ${demoUser.cro}` : ""}
                      </span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={handleLogout}
                    className="cursor-pointer text-destructive"
                  >
                    <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
                    Sair da sessão
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
              title={user?.full_name}
            >
              {user ? getInitials(user.full_name) : "VO"}
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>

      <GlobalCommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
