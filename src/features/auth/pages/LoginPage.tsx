import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Info, LogIn, UserCheck } from "lucide-react";
import logoAsset from "@/assets/vitalis-logo.png.asset.json";
import { DEMO_USERS, ROLE_LABELS } from "@/features/auth/api/auth.repository";
import {
  useLoginMutation,
  useSessionQuery,
  useSwitchDemoUserMutation,
} from "@/features/auth/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const loginSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido"),
  password: z.string().min(4, "A senha deve ter ao menos 4 caracteres"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { data: session } = useSessionQuery();
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLoginMutation();
  const switchDemoMutation = useSwitchDemoUserMutation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const from =
    (location.state as { from?: string } | null)?.from &&
    (location.state as { from?: string }).from !== "/login"
      ? (location.state as { from: string }).from
      : "/pacientes";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: DEMO_USERS[0].email,
      password: "demo",
    },
  });

  if (session) {
    return <Navigate to={from} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMessage(null);
    try {
      await loginMutation.mutateAsync(values);
      navigate(from, { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Não foi possível entrar.");
    }
  };

  const handleDemoUserLogin = async (userId: string) => {
    setErrorMessage(null);
    try {
      await switchDemoMutation.mutateAsync(userId);
      navigate(from, { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao selecionar perfil demo.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <img
              src={logoAsset.url}
              alt="Vitalis Odonto"
              className="h-12 w-12 object-contain"
              loading="eager"
            />
            <div className="text-left">
              <span className="block font-display text-2xl font-bold tracking-tight text-text-strong">
                Vitalis Odonto
              </span>
              <span className="block text-xs font-medium text-muted-foreground">
                Gestão clínica odontológica
              </span>
            </div>
          </div>
        </div>

        <Alert className="border-primary/30 bg-primary-50/70 text-primary-800">
          <Info className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Ambiente Demo (sem backend)</AlertTitle>
          <AlertDescription className="text-xs text-primary-800/90">
            Dados fictícios mantidos em memória apenas para demonstração. Autenticação real e
            persistência em banco são obrigatórias para produção.
          </AlertDescription>
        </Alert>

        <Card>
          <CardHeader>
            <CardTitle>Entrar na clínica</CardTitle>
            <CardDescription>
              Use um perfil de demonstração abaixo ou informe um e-mail demo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-email">E-mail</Label>
                <Input id="login-email" type="email" autoComplete="email" {...register("email")} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Senha</Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>

              {errorMessage && (
                <p className="rounded-md bg-destructive-50 px-3 py-2 text-xs text-destructive-700">
                  {errorMessage}
                </p>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={loginMutation.isPending || switchDemoMutation.isPending}
              >
                <LogIn className="mr-2 h-4 w-4" aria-hidden="true" />
                Entrar
              </Button>
            </form>

            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Acesso rápido (perfis demo)
              </p>
              <div className="grid gap-2">
                {DEMO_USERS.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => handleDemoUserLogin(user.id)}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <div>
                      <p className="text-sm font-medium text-text-strong">{user.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {user.roles.map((r) => ROLE_LABELS[r]).join(" + ")}
                        {user.cro ? ` · ${user.cro}` : ""}
                      </p>
                    </div>
                    <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
