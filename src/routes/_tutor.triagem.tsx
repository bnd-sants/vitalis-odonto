import { createFileRoute, Link, Outlet, useNavigate, useRouterState, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Lightbox } from "@/components/Lightbox";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useVitalisStore } from "@/data/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ArrowLeft, ArrowRight, User, Calendar as CalendarIcon, UserCircle2, ClipboardList,
  Stethoscope, X, AlertTriangle, Info, ImagePlus, Shield, Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  categoriasParte1, categoriasParte2, calcularDeSelecionados, getItemById, type CategoriaSintoma,
} from "@/data/sintomas-categorias";
import { nomeEspecialidade, type EspecialidadeId } from "@/config/municipio";
import { cn } from "@/lib/utils";
import { blocosTriagem, type RespostasEspecialidades } from "@/data/triagem-especialidades";
import { BlocoEspecialidade } from "@/components/triagem/BlocoEspecialidade";
import { AnimatePresence, motion } from "framer-motion";

export const Route = createFileRoute("/_tutor/triagem")({
  validateSearch: (s: Record<string, unknown>) => ({ edit: typeof s.edit === "string" ? s.edit : undefined }),
  head: () => ({
    meta: [
      { title: "Triagem online — Vitalis Belém" },
      { name: "description", content: "Triagem online gratuita, validada por médico municipal de Belém." },
    ],
  }),
  component: TriagemRoute,
});

function TriagemRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname !== "/triagem") return <Outlet />;
  return <Triagem />;
}

type Fase = number;
const TOTAL_FASES = 10;
const FASE_REVISAO = 10;
const faseParaBloco = (fase: number) => (fase >= 4 && fase <= 9 ? blocosTriagem[fase - 4] : undefined);

function Triagem() {
  const navigate = useNavigate();
  const { adicionarTriagem, setUltimaTriagemId, triagens } = useVitalisStore();
  const { edit } = useSearch({ from: "/_tutor/triagem" });
  const [fase, setFase] = useState<Fase>(1);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const [faixa, setFaixa] = useState<"adulto" | "crianca" | "idoso" | "">("");
  const [idadeValor, setIdadeValor] = useState("");
  const [respNome, setRespNome] = useState("");
  const [respCpf, setRespCpf] = useState("");
  const [respTel, setRespTel] = useState("");
  const [respEnd, setRespEnd] = useState("");
  const [pacienteNome, setPacienteNome] = useState("");
  const [pacienteDoc, setPacienteDoc] = useState("");
  const [sexo, setSexo] = useState<"masculino" | "feminino" | "">("");
  const [cartaoSus, setCartaoSus] = useState("");
  const [municipe, setMunicipe] = useState<"sim" | "nao" | "">("");
  const [comprovante, setComprovante] = useState<{ nome: string; url: string } | null>(null);

  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [obs, setObs] = useState("");
  const [anexos, setAnexos] = useState<{ nome: string; url: string }[]>([]);

  const [respostas, setRespostas] = useState<RespostasEspecialidades>({});
  const setRespostaBloco = (especialidadeId: string, perguntaId: string, valor: unknown) =>
    setRespostas((r) => ({ ...r, [especialidadeId]: { ...(r[especialidadeId] ?? {}), [perguntaId]: valor } }));

  const onAnexar = (files: FileList | null) => {
    if (!files) return;
    const restante = 5 - anexos.length;
    if (restante <= 0) { toast.error("Máximo de 5 fotos por triagem."); return; }
    const lista = Array.from(files).slice(0, restante);
    Promise.all(lista.map((f) => new Promise<{ nome: string; url: string } | null>((resolve) => {
      if (!f.type.startsWith("image/")) return resolve(null);
      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} excede 5MB.`); return resolve(null); }
      const reader = new FileReader();
      reader.onload = () => resolve({ nome: f.name, url: String(reader.result) });
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(f);
    }))).then((res) => {
      const novos = res.filter((x): x is { nome: string; url: string } => !!x);
      if (novos.length) setAnexos((a) => [...a, ...novos]);
    });
  };
  const removerAnexo = (idx: number) => setAnexos((a) => a.filter((_, i) => i !== idx));

  useEffect(() => {
    if (!edit) return;
    const t = triagens.find((x) => x.id === edit || x.protocolo === edit);
    if (!t) return;
    setPacienteNome(t.animal.nome);
    setRespNome(t.tutor.nome);
    setRespTel(t.tutor.telefone);
    setSelecionados(new Set(t.etapas.sintomas ?? []));
    setObs(t.etapas.observacoes ?? "");
    if (t.etapas.anexos?.length) setAnexos(t.etapas.anexos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit]);

  const [aceite, setAceite] = useState(false);
  const [aceiteTermo, setAceiteTermo] = useState(false);

  const valida1 = () => Boolean(faixa && idadeValor && respNome && respTel && respEnd && pacienteNome && municipe === "sim" && comprovante);

  const [redFlagAtivo, setRedFlagAtivo] = useState<{ id: string; label: string } | null>(null);

  const toggle = (id: string) => {
    setSelecionados((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else {
        n.add(id);
        const item = getItemById(id);
        if (item?.redFlag) setRedFlagAtivo({ id, label: item.label });
      }
      return n;
    });
  };

  const ids = useMemo(() => Array.from(selecionados), [selecionados]);
  const motor = useMemo(() => calcularDeSelecionados(ids), [ids]);
  const especialidadeFinal: EspecialidadeId | "urgencia" = motor.sugestao;

  const tituloFase = (f: Fase): { subtitulo: string } => {
    if (f === 1) return { subtitulo: "Dados iniciais" };
    if (f === 2) return { subtitulo: "Sintomas Detalhados" };
    if (f === 3) return { subtitulo: "Sintomas Detalhados (Continuação)" };
    if (f === FASE_REVISAO) return { subtitulo: "Revisão e envio" };
    const b = faseParaBloco(f);
    return { subtitulo: b ? b.titulo : "" };
  };

  const exigeProvaVisual = motor.redFlags.length > 0;

  const podeAvancar = (): boolean => {
    if (fase === 1) return valida1();
    if (fase === 3 && exigeProvaVisual) return anexos.length >= 1 && aceiteTermo;
    if (fase === FASE_REVISAO) return aceite;
    return true;
  };

  const [enviando, setEnviando] = useState(false);

  const finalizar = async () => {
    if (enviando) return;
    setEnviando(true);
    const loadingId = toast.loading("Enviando sua triagem...");
    try {
      await new Promise((r) => setTimeout(r, 700));
      const t = adicionarTriagem({
        paciente: {
          nome: pacienteNome,
          especie: (faixa || "adulto") as "adulto" | "crianca" | "idoso",
          raca: `${faixa || "adulto"} ${idadeValor} anos`,
          sexo: sexo || "masculino",
          idade: `${idadeValor} anos`,
        },
        responsável: { nome: respNome, telefone: respTel },
        canal: "online",
        etapas: {
          sintomas: ids, observacoes: obs, chipsIA: ids,
          anexos: anexos.length ? anexos : undefined,
        },
      });
      setUltimaTriagemId(t.id);
      toast.success("Triagem enviada com sucesso!", { id: loadingId, description: `Protocolo ${t.protocolo} gerado.` });
      navigate({ to: "/triagem/resultado" });
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível enviar sua triagem.", { id: loadingId });
      setEnviando(false);
    }
  };

  const progresso = Math.round((fase / TOTAL_FASES) * 100);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      {enviando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm" role="alert">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-8 py-6 shadow-lg">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
            <p className="text-sm font-semibold text-text-strong">Enviando sua triagem...</p>
          </div>
        </div>
      )}
      {lightboxIdx !== null && anexos[lightboxIdx] && (
        <Lightbox fotos={anexos} index={lightboxIdx} onClose={() => setLightboxIdx(null)} onIndexChange={setLightboxIdx} />
      )}
      {redFlagAtivo && (<RedFlagModal sintoma={redFlagAtivo.label} onClose={() => setRedFlagAtivo(null)} />)}

      <div className="border-b border-border bg-surface">
        <div className="container-app flex h-14 items-center justify-between">
          <h1 className="font-display text-sm font-semibold text-text-strong">Triagem</h1>
          {enviando ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground opacity-50">Cancelar <X className="h-4 w-4" /></span>
          ) : (
            <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-text-strong">Cancelar <X className="h-4 w-4" /></Link>
          )}
        </div>
      </div>

      <div className="container-app py-6 md:py-10">
        <div className="mx-auto max-w-2xl">
          <TabsHeader fase={fase} progresso={progresso} />
          <p className="mt-3 text-sm text-muted-foreground">{tituloFase(fase).subtitulo}</p>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={fase} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}>
              {fase === 1 && (
                <FaseInicial
                  faixa={faixa} setFaixa={setFaixa}
                  idadeValor={idadeValor} setIdadeValor={setIdadeValor}
                  respNome={respNome} setRespNome={setRespNome}
                  respCpf={respCpf} setRespCpf={setRespCpf}
                  respTel={respTel} setRespTel={setRespTel}
                  respEnd={respEnd} setRespEnd={setRespEnd}
                  pacienteNome={pacienteNome} setPacienteNome={setPacienteNome}
                  pacienteDoc={pacienteDoc} setPacienteDoc={setPacienteDoc}
                  sexo={sexo} setSexo={setSexo}
                  cartaoSus={cartaoSus} setCartaoSus={setCartaoSus}
                  municipe={municipe} setMunicipe={setMunicipe}
                  comprovante={comprovante} setComprovante={setComprovante}
                />
              )}
              {fase === 2 && (
                <FaseSintomas categorias={categoriasParte1} selecionados={selecionados} toggle={toggle}
                  instrucao="Selecione todos os sintomas que o paciente está apresentando no momento." />
              )}
              {fase === 3 && (
                <FaseSintomas categorias={categoriasParte2} selecionados={selecionados} toggle={toggle}
                  instrucao="Continue marcando os sintomas observados. Quanto mais detalhes, mais preciso o encaminhamento."
                  extra={
                    <div className="mt-6 space-y-6">
                      <div>
                        <Label className="text-sm font-semibold text-text-strong">Observações adicionais (opcional)</Label>
                        <Textarea rows={4} className="mt-2" placeholder="Há quanto tempo começou? Algo mais que devemos saber?" value={obs} onChange={(e) => setObs(e.target.value)} />
                      </div>
                      <div>
                        <Label className="text-sm font-semibold text-text-strong">Fotos {exigeProvaVisual ? "(obrigatório)" : "(opcional)"}</Label>
                        {exigeProvaVisual && (
                          <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-destructive">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            Foto obrigatória para o sintoma grave selecionado.
                          </p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">Anexe até 5 fotos (máx. 5MB cada) para ajudar a equipe.</p>
                        <label htmlFor="anexos-triagem" className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-muted/30 px-4 py-6 text-center transition hover:bg-muted/50">
                          <ImagePlus className="h-6 w-6 text-primary" />
                          <span className="text-sm font-medium text-text-strong">Toque para adicionar fotos</span>
                          <span className="text-xs text-muted-foreground">JPG, PNG ou HEIC — câmera ou galeria</span>
                          <input id="anexos-triagem" type="file" accept="image/*" multiple capture="environment" className="hidden"
                            onChange={(e) => { onAnexar(e.target.files); e.target.value = ""; }} />
                        </label>
                        {anexos.length > 0 && (
                          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                            {anexos.map((a, i) => (
                              <li key={`${a.nome}-${i}`} className="group relative aspect-square overflow-hidden rounded-md border border-border bg-muted">
                                <button type="button" onClick={() => setLightboxIdx(i)} className="absolute inset-0 h-full w-full cursor-zoom-in" aria-label={`Ampliar ${a.nome}`}>
                                  <img src={a.url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                                </button>
                                <button type="button" onClick={() => removerAnexo(i)} aria-label={`Remover ${a.nome}`}
                                  className="absolute right-1 top-1 rounded-full bg-background/90 p-1 text-foreground shadow-sm transition hover:bg-destructive hover:text-destructive-foreground">
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {exigeProvaVisual && (
                        <Alert variant="destructive">
                          <AlertTriangle className="h-4 w-4" />
                          <AlertTitle>Risco de Reclassificação</AlertTitle>
                          <AlertDescription>
                            Você selecionou uma Emergência Grave. Ao chegar no hospital, o paciente passará por validação imediata.
                            Caso o quadro não corresponda ao relatado, o paciente perderá a prioridade e será redirecionado para o <strong>FINAL DA FILA VERDE</strong>.
                          </AlertDescription>
                          <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm font-medium text-destructive">
                            <Checkbox checked={aceiteTermo} onCheckedChange={(v) => setAceiteTermo(v === true)}
                              className="mt-0.5 border-destructive data-[state=checked]:bg-destructive data-[state=checked]:text-destructive-foreground" />
                            <span>Estou ciente das regras de reclassificação.</span>
                          </label>
                        </Alert>
                      )}
                    </div>
                  }
                />
              )}
              {fase >= 4 && fase <= 9 && faseParaBloco(fase) && (
                <BlocoEspecialidade bloco={faseParaBloco(fase)!} respostas={respostas[faseParaBloco(fase)!.id] ?? {}}
                  setResposta={(perg, val) => setRespostaBloco(faseParaBloco(fase)!.id, perg, val)} />
              )}
              {fase === FASE_REVISAO && (
                <FaseRevisao
                  respNome={respNome} respTel={respTel} respEnd={respEnd}
                  pacienteNome={pacienteNome} faixa={faixa} idade={`${idadeValor} anos`}
                  especialidade={especialidadeFinal}
                  selecionados={ids} redFlags={motor.redFlags} obs={obs}
                  aceite={aceite} setAceite={setAceite}
                />
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-6 flex flex-col gap-3">
            {fase < TOTAL_FASES ? (
              <Button size="lg" disabled={!podeAvancar()} onClick={() => setFase(fase + 1)}>
                Próximo <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            ) : (
              <Button size="lg" disabled={!aceite || enviando} onClick={finalizar}>
                {enviando ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando...</>) : "Finalizar e Enviar"}
              </Button>
            )}
            {fase > 1 && (
              <Button variant="outline" size="lg" disabled={enviando} onClick={() => setFase(fase - 1)}>
                <ArrowLeft className="mr-1.5 h-4 w-4" /> Anterior
              </Button>
            )}
          </div>
        </div>
      </div>

      <footer className="mt-10 border-t border-border bg-surface py-8">
        <div className="container-app mx-auto max-w-2xl text-center">
          <p className="font-display text-xl font-semibold text-primary">Vitalis Belém</p>
          <p className="mt-2 text-xs text-muted-foreground">© 2026 Vitalis Belém — Prefeitura Municipal</p>
        </div>
      </footer>
    </div>
  );
}

function TabsHeader({ fase, progresso }: { fase: number; progresso: number }) {
  const bloco = faseParaBloco(fase);
  const especialidadeLabel = bloco ? bloco.nome : "Especialidade";
  const ativo: "inicial" | "esp" | "revisao" = fase <= 3 ? "inicial" : fase === FASE_REVISAO ? "revisao" : "esp";
  const Tab = ({ label, on, disabled }: { label: string; on: boolean; disabled?: boolean }) => (
    <div className={cn("flex-1 px-1 pb-2 text-center text-sm font-medium transition-colors",
      on ? "text-primary" : disabled ? "text-muted-foreground/60" : "text-muted-foreground")}>{label}</div>
  );
  return (
    <div>
      <div className="flex items-end gap-2">
        <Tab label="Triagem Inicial" on={ativo === "inicial"} />
        <Tab label={especialidadeLabel} on={ativo === "esp"} disabled={!bloco} />
        <Tab label="Revisão" on={ativo === "revisao"} />
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-gradient-to-r from-primary to-success transition-all" style={{ width: `${progresso}%` }} />
      </div>
    </div>
  );
}

function SectionCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (<div className={cn("mt-6 rounded-2xl border border-border bg-surface p-5 shadow-sm md:p-6", className)}>{children}</div>);
}
function SectionHeader({ icon: Icon, titulo }: { icon: typeof User; titulo: string }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-50 text-primary"><Icon className="h-5 w-5" /></span>
      <h2 className="font-display text-lg font-semibold text-text-strong">{titulo}</h2>
    </div>
  );
}
function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (<div><Label className="text-sm font-medium">{label}</Label><div className="mt-1.5">{children}</div></div>);
}

function FaseInicial(props: {
  faixa: "adulto" | "crianca" | "idoso" | ""; setFaixa: (v: "adulto" | "crianca" | "idoso") => void;
  idadeValor: string; setIdadeValor: (v: string) => void;
  respNome: string; setRespNome: (v: string) => void;
  respCpf: string; setRespCpf: (v: string) => void;
  respTel: string; setRespTel: (v: string) => void;
  respEnd: string; setRespEnd: (v: string) => void;
  pacienteNome: string; setPacienteNome: (v: string) => void;
  pacienteDoc: string; setPacienteDoc: (v: string) => void;
  sexo: "masculino" | "feminino" | ""; setSexo: (v: "masculino" | "feminino") => void;
  cartaoSus: string; setCartaoSus: (v: string) => void;
  municipe: "sim" | "nao" | ""; setMunicipe: (v: "sim" | "nao") => void;
  comprovante: { nome: string; url: string } | null;
  setComprovante: (v: { nome: string; url: string } | null) => void;
}) {
  return (
    <div>
      <SectionCard>
        <SectionHeader icon={User} titulo="Faixa etária do paciente" />
        <div className="grid grid-cols-3 gap-3">
          {(["crianca", "adulto", "idoso"] as const).map((f) => {
            const label = f === "crianca" ? "Criança" : f === "adulto" ? "Adulto" : "Idoso";
            const ativo = props.faixa === f;
            return (
              <button key={f} type="button" onClick={() => props.setFaixa(f)}
                className={cn("flex flex-col items-center gap-2 rounded-xl border bg-background p-4 transition-all",
                  ativo ? "border-primary bg-primary-50 ring-2 ring-primary/20" : "border-border hover:border-primary/40")}
                aria-pressed={ativo}>
                <span className={cn("grid h-10 w-10 place-items-center rounded-full", ativo ? "bg-primary text-primary-foreground" : "bg-primary-50 text-primary")}>
                  <User className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-text-strong">{label}</span>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard>
        <SectionHeader icon={CalendarIcon} titulo="Qual a idade?" />
        <div className="grid gap-3">
          <div>
            <Label className="text-sm">Idade em anos</Label>
            <Input className="mt-1.5" placeholder="Ex: 34" inputMode="numeric" value={props.idadeValor} onChange={(e) => props.setIdadeValor(e.target.value)} />
          </div>
        </div>
      </SectionCard>

      <SectionCard>
        <SectionHeader icon={UserCircle2} titulo="Dados do Responsável" />
        <div className="grid gap-3">
          <Campo label="Nome completo"><Input value={props.respNome} onChange={(e) => props.setRespNome(e.target.value)} placeholder="Nome do responsável (você mesmo se for o paciente)" /></Campo>
          <Campo label="CPF"><Input value={props.respCpf} onChange={(e) => props.setRespCpf(e.target.value)} placeholder="000.000.000-00" /></Campo>
          <Campo label="Telefone"><Input value={props.respTel} onChange={(e) => props.setRespTel(e.target.value)} placeholder="(00) 00000-0000" /></Campo>
          <Campo label="Endereço"><Input value={props.respEnd} onChange={(e) => props.setRespEnd(e.target.value)} placeholder="Rua, número, bairro" /></Campo>
        </div>
      </SectionCard>

      <SectionCard>
        <SectionHeader icon={Shield} titulo="Validação Municipal" />
        <div className="grid gap-3">
          <Label className="text-sm">O paciente reside no município de Belém?</Label>
          <div className="grid grid-cols-2 gap-2">
            {(["sim", "nao"] as const).map((v) => (
              <button key={v} type="button" onClick={() => { props.setMunicipe(v); if (v === "nao") props.setComprovante(null); }}
                className={cn("rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                  props.municipe === v ? "border-primary bg-primary-50 text-primary" : "border-border bg-background text-text-strong hover:border-primary/40")}>
                {v === "sim" ? "Sim" : "Não"}
              </button>
            ))}
          </div>
          {props.municipe === "nao" && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                O atendimento público é exclusivo para residentes. Em caso de urgência extrema, dirija-se à emergência do hospital municipal mais próximo.
              </AlertDescription>
            </Alert>
          )}
          {props.municipe === "sim" && (
            <div>
              <Label className="text-sm font-semibold text-text-strong">Foto do Comprovante de Residência</Label>
              <label htmlFor="comprovante-residencia" className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-muted/30 px-4 py-6 text-center transition hover:bg-muted/50">
                <Upload className="h-5 w-5 text-text-soft" />
                {props.comprovante ? (<span className="text-sm font-medium text-primary">{props.comprovante.nome}</span>) : (
                  <><span className="text-sm font-medium text-text-strong">Toque para anexar</span>
                    <span className="text-xs text-text-soft">Conta de luz, água ou telefone recente.</span></>
                )}
                <input id="comprovante-residencia" type="file" accept="image/*,application/pdf" className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    if (f.size > 5 * 1024 * 1024) { toast.error("Arquivo excede 5MB."); return; }
                    const reader = new FileReader();
                    reader.onload = () => props.setComprovante({ nome: f.name, url: String(reader.result) });
                    reader.readAsDataURL(f);
                  }} />
              </label>
              {props.comprovante && (
                <button type="button" onClick={() => props.setComprovante(null)} className="mt-2 text-xs text-text-soft underline">Remover comprovante</button>
              )}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard>
        <SectionHeader icon={ClipboardList} titulo="Dados do Paciente" />
        <div className="grid gap-3">
          <Campo label="Nome completo do paciente"><Input value={props.pacienteNome} onChange={(e) => props.setPacienteNome(e.target.value)} placeholder="Ex: João da Silva" /></Campo>
          <Campo label="CPF do paciente (opcional)"><Input value={props.pacienteDoc} onChange={(e) => props.setPacienteDoc(e.target.value)} placeholder="000.000.000-00" /></Campo>
          <Campo label="Sexo">
            <div className="grid grid-cols-2 gap-2">
              {(["masculino", "feminino"] as const).map((s) => (
                <button key={s} type="button" onClick={() => props.setSexo(s)}
                  className={cn("rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                    props.sexo === s ? "border-primary bg-primary-50 text-primary" : "border-border bg-background text-text-strong hover:border-primary/40")}>
                  {s === "masculino" ? "Masculino" : "Feminino"}
                </button>
              ))}
            </div>
          </Campo>
          <Campo label="Cartão SUS (opcional)"><Input value={props.cartaoSus} onChange={(e) => props.setCartaoSus(e.target.value)} placeholder="000 0000 0000 0000" inputMode="numeric" /></Campo>
        </div>
      </SectionCard>
    </div>
  );
}

function FaseSintomas({ categorias, selecionados, toggle, instrucao, extra }: {
  categorias: CategoriaSintoma[]; selecionados: Set<string>; toggle: (id: string) => void; instrucao: string; extra?: React.ReactNode;
}) {
  return (
    <div>
      <p className="mt-4 text-sm text-muted-foreground">{instrucao}</p>
      <div className="mt-4 space-y-4">
        {categorias.map((cat) => (<CategoriaCard key={cat.id} categoria={cat} selecionados={selecionados} toggle={toggle} />))}
      </div>
      {extra}
    </div>
  );
}

function CategoriaCard({ categoria, selecionados, toggle }: { categoria: CategoriaSintoma; selecionados: Set<string>; toggle: (id: string) => void; }) {
  const Icone = categoria.icone;
  return (
    <div className={cn("rounded-2xl border border-border bg-surface border-t-4 p-4 shadow-sm", categoria.cor)}>
      <div className="mb-3 flex items-center gap-2">
        <Icone className={cn("h-5 w-5", categoria.textoCor)} />
        <h2 className={cn("font-display text-base font-bold uppercase tracking-wide", categoria.textoCor)}>{categoria.nome}</h2>
      </div>
      <div className="space-y-1">
        {categoria.itens.map((it) => {
          const ativo = selecionados.has(it.id);
          return (
            <label key={it.id} className={cn("flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 transition-colors", ativo ? "bg-primary-50" : "hover:bg-muted")}>
              <Checkbox checked={ativo} onCheckedChange={() => toggle(it.id)} className="mt-0.5" />
              <span className="text-sm leading-snug text-text-strong">
                {it.label}
                {it.redFlag && (<AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-destructive align-text-bottom" />)}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function FaseRevisao({ respNome, respTel, respEnd, pacienteNome, faixa, idade, especialidade, selecionados, redFlags, obs, aceite, setAceite }: {
  respNome: string; respTel: string; respEnd: string;
  pacienteNome: string; faixa: string; idade: string;
  especialidade: EspecialidadeId | "urgencia";
  selecionados: string[]; redFlags: string[]; obs: string;
  aceite: boolean; setAceite: (v: boolean) => void;
}) {
  const faixaLabel = faixa === "crianca" ? "Criança" : faixa === "idoso" ? "Idoso" : "Adulto";
  const especialidadeLabel = especialidade === "urgencia" ? "Urgência" : nomeEspecialidade(especialidade);
  return (
    <SectionCard>
      {redFlags.length > 0 && (
        <div className="mb-4 rounded-xl border border-destructive/40 bg-destructive-50 p-4 text-destructive-700">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-display text-sm font-semibold">Sinais de alerta detectados</p>
              <p className="mt-1 text-xs">Identificamos {redFlags.length} sinal(is) que requer(em) avaliação imediata. O atendimento será priorizado.</p>
            </div>
          </div>
        </div>
      )}
      <Bloco titulo="Dados do Responsável" icone={UserCircle2}>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <ItemVal rotulo="Nome" valor={respNome} />
          <ItemVal rotulo="Telefone" valor={respTel} />
          <ItemVal rotulo="Endereço" valor={respEnd} className="sm:col-span-2" />
        </div>
      </Bloco>
      <Bloco titulo="Dados do Paciente" icone={User}>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <ItemVal rotulo="Nome" valor={pacienteNome} />
          <ItemVal rotulo="Faixa etária" valor={faixaLabel} />
          <ItemVal rotulo="Idade" valor={idade} />
        </div>
      </Bloco>
      <Bloco titulo="Encaminhamento sugerido" icone={Stethoscope}>
        <div className="rounded-lg bg-primary-50 px-4 py-3">
          <p className="text-sm font-medium text-primary-800">
            <span className={cn("mr-1", especialidade === "urgencia" ? "text-destructive" : "text-success")}>●</span>
            {especialidadeLabel}
          </p>
          <p className="mt-1 text-xs text-text-soft">
            Calculado a partir dos {selecionados.length} sintoma(s) marcado(s). Validado por médico antes do atendimento.
          </p>
        </div>
      </Bloco>
      {selecionados.length > 0 && (
        <Bloco titulo={`Sintomas marcados (${selecionados.length})`} icone={ClipboardList}>
          <ul className="flex flex-wrap gap-2">
            {selecionados.map((id) => {
              const it = getItemById(id); if (!it) return null;
              return (
                <li key={id} className={cn("rounded-full border px-2.5 py-1 text-xs",
                  it.redFlag ? "border-destructive/40 bg-destructive-50 text-destructive-700" : "border-border bg-muted text-text-strong")}>
                  {it.label}
                </li>
              );
            })}
          </ul>
        </Bloco>
      )}
      {obs && (
        <Bloco titulo="Observações Adicionais" icone={Info}>
          <div className="rounded-lg border border-border bg-background p-3 text-sm text-text-strong">{obs}</div>
        </Bloco>
      )}
      <div className="mt-6 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive-50 p-4 text-sm text-destructive-700">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>A triagem não substitui uma avaliação médica presencial. Em caso de emergência grave, dirija-se imediatamente à unidade.</p>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-text-strong">
        <Checkbox checked={aceite} onCheckedChange={(v) => setAceite(Boolean(v))} className="mt-0.5" />
        <span>Declaro que as informações fornecidas são verdadeiras e estou ciente de que a prioridade de atendimento é baseada na gravidade do quadro clínico.</span>
      </label>
    </SectionCard>
  );
}

function Bloco({ titulo, icone: Icone, children }: { titulo: string; icone: typeof User; children: React.ReactNode }) {
  return (
    <div className="mt-5 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div className="mb-3 flex items-center gap-2 text-primary">
        <Icone className="h-4 w-4" />
        <h3 className="font-display text-base font-semibold">{titulo}</h3>
      </div>
      {children}
    </div>
  );
}

function ItemVal({ rotulo, valor, className }: { rotulo: string; valor: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-xs text-text-soft">{rotulo}</p>
      <p className="text-sm font-medium text-text-strong">{valor || "—"}</p>
    </div>
  );
}

function RedFlagModal({ sintoma, onClose }: { sintoma: string; onClose: () => void }) {
  const hospitalNome = "Hospital Municipal Vitalis";
  const hospitalEndereco = "Av. José Bonifácio, 578 - Fátima, Belém - PA";
  const hospitalTel = "(91) 3000-0002";
  const rotaUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(hospitalEndereco)}`;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-destructive/30 bg-surface shadow-2xl">
        <div className="flex items-start gap-3 bg-destructive-50 px-5 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-destructive text-destructive-foreground"><AlertTriangle className="h-5 w-5" /></span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-destructive">Sinal de emergência</p>
            <h2 className="font-display text-lg font-semibold text-destructive-700">{sintoma}</h2>
          </div>
        </div>
        <div className="space-y-3 px-5 py-4 text-sm text-text-strong">
          <p className="font-semibold">Primeiros socorros imediatos:</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
            <li>Mantenha o paciente calmo, em local fresco e ventilado.</li>
            <li>Evite oferecer comida, água ou medicamentos sem orientação.</li>
            <li>Se houver sangramento, faça compressão leve com pano limpo.</li>
            <li>Transporte com cuidado, evitando movimentos bruscos.</li>
          </ol>
          <div className="rounded-lg border border-destructive/30 bg-destructive-50/50 p-3 text-xs">
            <p className="font-semibold text-destructive-700">Procure atendimento agora</p>
            <p className="mt-1 text-text-strong">{hospitalNome}</p>
            <p className="text-muted-foreground">{hospitalEndereco}</p>
          </div>
        </div>
        <div className="grid gap-2 border-t border-border px-5 py-4 sm:grid-cols-2">
          <a href={rotaUrl} target="_blank" rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground hover:bg-destructive/90">
            Traçar rota agora
          </a>
          <a href={`tel:${hospitalTel.replace(/\D/g, "")}`}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-destructive/40 px-4 py-2.5 text-sm font-semibold text-destructive-700 hover:bg-destructive-50">
            Ligar {hospitalTel}
          </a>
          <button type="button" onClick={onClose} className="sm:col-span-2 mt-1 text-center text-xs font-medium text-muted-foreground hover:text-text-strong">
            Entendi, continuar a triagem mesmo assim
          </button>
        </div>
      </div>
    </div>
  );
}
