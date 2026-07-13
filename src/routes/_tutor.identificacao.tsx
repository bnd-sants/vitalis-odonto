import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Mail, Phone, ShieldCheck, ArrowLeft, ArrowRight, KeyRound } from "lucide-react";

export const Route = createFileRoute("/_tutor/identificacao")({
  head: () => ({
    meta: [
      { title: "Identificação — Vitalis Belém" },
      { name: "description", content: "Vincule sua triagem ao cadastro municipal por SMS ou e-mail." },
    ],
  }),
  component: Identificacao,
});

type Canal = "sms" | "email";

function Identificacao() {
  const navigate = useNavigate();
  const [canal, setCanal] = useState<Canal>("sms");
  const [contato, setContato] = useState("");
  const [codigo, setCodigo] = useState("");
  const [etapa, setEtapa] = useState<"envio" | "verificacao">("envio");
  const [enviando, setEnviando] = useState(false);
  const [verificando, setVerificando] = useState(false);

  const contatoValido =
    canal === "sms"
      ? contato.replace(/\D/g, "").length >= 10
      : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contato.trim());

  async function enviarCodigo() {
    if (!contatoValido) {
      toast.error(canal === "sms" ? "Informe um celular válido." : "Informe um e-mail válido.");
      return;
    }
    setEnviando(true);
    await new Promise((r) => setTimeout(r, 700));
    setEnviando(false);
    setEtapa("verificacao");
    toast.success(`Código enviado por ${canal === "sms" ? "SMS" : "e-mail"}.`, {
      description: "Use o código 000000 para simular a verificação.",
    });
  }

  async function verificar() {
    if (codigo.trim().length !== 6) {
      toast.error("O código tem 6 dígitos.");
      return;
    }
    setVerificando(true);
    await new Promise((r) => setTimeout(r, 700));
    setVerificando(false);
    toast.success("Identificação confirmada.");
    navigate({ to: "/meus-atendimentos" });
  }

  return (
    <div className="container-app py-10 md:py-16">
      <div className="mx-auto max-w-xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary-700">Paciente</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-text-strong">
          Identifique-se para acompanhar
        </h1>
        <p className="mt-2 text-base text-muted-foreground">
          Enviamos um código de 6 dígitos para vincular a triagem ao seu cadastro municipal.
        </p>

        <Card className="mt-6 border-border bg-surface p-6">
          {etapa === "envio" ? (
            <>
              <Tabs value={canal} onValueChange={(v) => setCanal(v as Canal)}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="sms" className="gap-2"><Phone className="h-4 w-4" />SMS</TabsTrigger>
                  <TabsTrigger value="email" className="gap-2"><Mail className="h-4 w-4" />E-mail</TabsTrigger>
                </TabsList>
                <TabsContent value="sms" className="mt-5 space-y-2">
                  <Label htmlFor="contato">Celular</Label>
                  <Input
                    id="contato"
                    inputMode="tel"
                    placeholder="(91) 99999 0000"
                    value={contato}
                    onChange={(e) => setContato(e.target.value)}
                  />
                  <p className="text-xs text-text-soft">Informe DDD e número. Enviaremos um SMS com o código.</p>
                </TabsContent>
                <TabsContent value="email" className="mt-5 space-y-2">
                  <Label htmlFor="contato">E-mail</Label>
                  <Input
                    id="contato"
                    type="email"
                    placeholder="voce@exemplo.com"
                    value={contato}
                    onChange={(e) => setContato(e.target.value)}
                  />
                  <p className="text-xs text-text-soft">Enviaremos o código de verificação para este e-mail.</p>
                </TabsContent>
              </Tabs>

              <div className="mt-6 flex flex-wrap justify-between gap-2">
                <Button asChild variant="outline">
                  <Link to="/"><ArrowLeft className="mr-1.5 h-4 w-4" />Voltar ao início</Link>
                </Button>
                <Button onClick={enviarCodigo} disabled={enviando || !contatoValido}>
                  {enviando ? "Enviando..." : "Enviar código"}
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary-50 text-primary-800">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-text-strong">Confirme o código</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Enviamos um código de 6 dígitos para <span className="font-medium text-text-strong">{contato}</span>.
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2">
                <Label htmlFor="codigo">Código de verificação</Label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-soft" />
                  <Input
                    id="codigo"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    className="pl-9 tracking-[0.5em]"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                  />
                </div>
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={enviarCodigo}
                >
                  Reenviar código
                </button>
              </div>

              <div className="mt-6 flex flex-wrap justify-between gap-2">
                <Button variant="outline" onClick={() => { setEtapa("envio"); setCodigo(""); }}>
                  <ArrowLeft className="mr-1.5 h-4 w-4" />Trocar contato
                </Button>
                <Button onClick={verificar} disabled={verificando || codigo.length !== 6}>
                  {verificando ? "Verificando..." : "Confirmar"}
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            </>
          )}
        </Card>

        <p className="mt-4 text-xs text-text-soft">
          Serviço oficial e gratuito. Seus dados são usados apenas para vincular a triagem ao cadastro municipal.
        </p>
      </div>
    </div>
  );
}