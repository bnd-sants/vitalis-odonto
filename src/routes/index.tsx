import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  CalendarCheck,
  ShieldCheck,
  Stethoscope,
  AlertTriangle,
  HeartPulse,
  Zap,
  Clock,
  Plus,
  Phone,
  MapPin,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Vitalis | Hospital Humano" },
      { name: "description", content: "Triagem online, agendamento e atendimento hospitalar humano com prioridade para urgências." },
      { property: "og:title", content: "Vitalis | Hospital Humano" },
      { property: "og:description", content: "Triagem online e atendimento hospitalar com prioridade para urgências." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="border-b border-border/60 bg-background/80 backdrop-blur sticky top-0 z-40">
        <div className="container-app flex h-16 items-center justify-between">
          <a href="#" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <HeartPulse className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">Vitalis</span>
          </a>
          <nav className="hidden items-center gap-8 text-sm font-medium text-text-soft md:flex">
            <a href="#servicos" className="hover:text-primary">Serviços</a>
            <a href="#como-funciona" className="hover:text-primary">Como funciona</a>
            <a href="#unidades" className="hover:text-primary">Unidades</a>
            <a href="#contato" className="hover:text-primary">Contato</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="hidden sm:inline-flex">
              <Phone className="mr-2 h-4 w-4" /> (91) 3000-0000
            </Button>
            <Button size="sm">Agendar</Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-[radial-gradient(ellipse_at_top,var(--color-primary-50)_0%,var(--color-background)_60%)] pb-16 pt-12 md:pb-24 md:pt-20">
        <div className="container-app">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-800">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Atendimento hospitalar humanizado
            </p>
            <h1 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight text-text-strong md:text-6xl">
              Cuidado hospitalar <span className="text-primary">mais rápido</span>,
              <br className="hidden md:block" /> mais <span className="text-success-700">humano</span>.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">
              Triagem online, agendamento inteligente e prioridade real para casos urgentes.
              Chegue ao hospital sabendo onde ir e o que esperar.
            </p>
            <div className="mx-auto mt-8 grid max-w-md gap-3 sm:grid-cols-2">
              <Button size="lg">
                <Stethoscope className="mr-2 h-4 w-4" /> Fazer triagem
              </Button>
              <Button size="lg" variant="outline" className="border-primary/30 text-primary hover:bg-primary-50">
                <CalendarCheck className="mr-2 h-4 w-4" /> Agendar consulta
              </Button>
            </div>

            <div className="mx-auto mt-10 grid max-w-2xl grid-cols-3 gap-6 text-left">
              {[
                { n: "24h", t: "Pronto-socorro" },
                { n: "+30", t: "Especialidades" },
                { n: "98%", t: "Satisfação" },
              ].map((s) => (
                <div key={s.t} className="text-center">
                  <p className="font-display text-2xl font-bold text-primary md:text-3xl">{s.n}</p>
                  <p className="text-xs text-muted-foreground md:text-sm">{s.t}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Serviços */}
      <section id="servicos" className="container-app py-16 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-text-strong md:text-4xl">
            Onde ser atendido
          </h2>
          <p className="mt-3 text-muted-foreground">
            Escolha o serviço certo para o seu caso e evite deslocamentos desnecessários.
          </p>
        </div>

        <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm transition hover:shadow-md">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-50 text-primary">
              <Plus className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-lg font-semibold text-primary">Ambulatório & Consultas</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Consultas eletivas, retornos, exames e acompanhamento com especialistas.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-text-strong">
              <Item ok>Clínica médica e pediatria</Item>
              <Item ok>Cardiologia, ortopedia e mais</Item>
              <Item ok>Exames laboratoriais e de imagem</Item>
            </ul>
          </div>

          <div className="rounded-2xl border-l-4 border-l-destructive border-y border-r border-y-border border-r-border bg-surface p-6 shadow-sm transition hover:shadow-md">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-destructive-50 text-destructive">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-lg font-semibold text-destructive">Pronto-Socorro 24h</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Estrutura completa para urgências, emergências, cirurgias e internação.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-text-strong">
              <Item alerta>Urgências e emergências</Item>
              <Item alerta>Centro cirúrgico</Item>
              <Item alerta>UTI adulto e pediátrica</Item>
            </ul>
          </div>
        </div>
      </section>

      {/* Benefícios */}
      <section className="border-y border-border bg-secondary/40 py-16 md:py-20">
        <div className="container-app">
          <div className="mx-auto grid max-w-4xl gap-8 sm:grid-cols-3">
            {[
              { Icon: Clock, t: "Menos tempo de espera", d: "Fluxo organizado por gravidade, para você ser atendido no tempo certo." },
              { Icon: AlertTriangle, t: "Prioridade real", d: "Casos graves identificados rapidamente pelo protocolo de triagem." },
              { Icon: Zap, t: "Tudo em um lugar", d: "Agenda, resultados de exames e prontuário no seu bolso." },
            ].map((b) => {
              const Icone = b.Icon;
              return (
                <div key={b.t} className="text-center">
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
                    <Icone className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-base font-semibold text-text-strong">{b.t}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{b.d}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="container-app py-16 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-text-strong md:text-4xl">
            Como funciona
          </h2>
          <p className="mt-3 text-muted-foreground">
            Três passos simples do sintoma ao atendimento.
          </p>
        </div>
        <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-3">
          {[
            { n: 1, t: "Triagem online", d: "Responda um breve questionário sobre seus sintomas em poucos minutos." },
            { n: 2, t: "Orientação imediata", d: "Receba a indicação: consulta ambulatorial ou pronto-socorro." },
            { n: 3, t: "Atendimento", d: "Agende o melhor horário ou dirija-se à unidade indicada sem filas surpresa." },
          ].map((s) => (
            <div key={s.n} className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
              <span className={cn(
                "grid h-10 w-10 place-items-center rounded-full font-bold text-primary-foreground",
                s.n === 1 ? "bg-primary" : s.n === 2 ? "bg-success" : "bg-primary-700",
              )}>
                {s.n}
              </span>
              <h3 className="mt-4 font-display text-base font-semibold text-text-strong">{s.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>

        <div className="mx-auto mt-10 max-w-md">
          <Button size="lg" className="w-full">
            Iniciar triagem agora <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        </div>
      </section>

      {/* Unidades */}
      <section id="unidades" className="border-t border-border bg-secondary/40 py-16 md:py-20">
        <div className="container-app">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-text-strong md:text-4xl">
              Nossas unidades
            </h2>
            <p className="mt-3 text-muted-foreground">
              Rede hospitalar Vitalis próxima de você.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { nome: "Vitalis Central", tipo: "Hospital", end: "Av. Nazaré, 1200 — Belém/PA", h24: true },
              { nome: "Vitalis Umarizal", tipo: "Ambulatório", end: "Tv. Quintino Bocaiúva, 500", h24: false },
              { nome: "Vitalis Marco", tipo: "Hospital", end: "Av. José Bonifácio, 3400", h24: true },
              { nome: "Vitalis Icoaraci", tipo: "Ambulatório", end: "Rua Manoel Barata, 88", h24: false },
              { nome: "Vitalis Cremação", tipo: "Ambulatório", end: "Tv. Barão do Triunfo, 210", h24: false },
              { nome: "Vitalis Val-de-Cans", tipo: "Hospital", end: "Rod. Arthur Bernardes, s/n", h24: true },
            ].map((u) => (
              <div key={u.nome} className="rounded-2xl border border-border bg-surface p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-text-soft">
                    {u.tipo}
                  </span>
                  {u.h24 && (
                    <span className="rounded-full bg-success-50 px-2 py-0.5 text-[10px] font-semibold text-success-700">
                      24h
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-display text-base font-semibold text-text-strong">{u.nome}</h3>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {u.end}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-app py-16 md:py-24">
        <div className="mx-auto max-w-4xl rounded-3xl bg-primary p-10 text-center text-primary-foreground shadow-lg md:p-14">
          <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
            Precisa de atendimento agora?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-primary-foreground/85">
            Faça a triagem online em menos de 3 minutos e receba a orientação certa para o seu caso.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="secondary">
              <Stethoscope className="mr-2 h-4 w-4" /> Fazer triagem
            </Button>
            <Button size="lg" variant="outline" className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10">
              <Phone className="mr-2 h-4 w-4" /> Falar com o hospital
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="contato" className="border-t border-border bg-surface">
        <div className="container-app flex flex-col items-center justify-between gap-4 py-8 text-sm text-muted-foreground md:flex-row">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground">
              <HeartPulse className="h-4 w-4" />
            </span>
            <span className="font-display font-semibold text-text-strong">Vitalis</span>
            <span>© {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#" className="hover:text-primary">Privacidade</a>
            <a href="#" className="hover:text-primary">Termos</a>
            <a href="#" className="hover:text-primary">Contato</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Item({ children, ok, alerta }: { children: React.ReactNode; ok?: boolean; alerta?: boolean }) {
  return (
    <li className="flex items-start gap-2">
      <span className={cn(
        "mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
        ok && "bg-success/10 text-success-700",
        alerta && "bg-destructive/10 text-destructive",
      )}>
        {ok ? "✓" : "▲"}
      </span>
      <span className="text-sm">{children}</span>
    </li>
  );
}
