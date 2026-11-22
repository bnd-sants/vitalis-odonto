# 5. Arquitetura Frontend — Vite + React

## Decisões de arquitetura

| Tema | Decisão |
|---|---|
| Base verificada | React 19 + Vite 8 + Tailwind 4 + TS; **TanStack Start/Router atual**, React Query, Zustand, RHF/Zod, Radix/shadcn |
| Alvo normativo | SPA `react-router-dom`; `createBrowserRouter` + rotas aninhadas; remover TanStack Router só após equivalência de rotas |
| Server state | React Query + repositories por feature; cache invalidado por mutation; API é autoridade |
| Client state | estado local para dialogs/seleção; Zustand somente para preferências/UI global; nunca prontuário financeiro duplicado |
| Formulários | React Hook Form + Zod compartilhando contratos de [04 — Dados](04-dados.md); erros pt-BR |
| Dependências | Feature importa `shared` e UI; não importa internals de outra feature; comunicação por tipos/eventos/repository |
| Testes | `*.test.ts(x)` colocalizados; regras puras sem render; componentes críticos com teste de interação |

## Estrutura de pastas

```text
src/
├─ app/
│  ├─ App.tsx
│  ├─ router.tsx
│  ├─ providers.tsx
│  └─ layouts/{AppLayout,PatientLayout,PrintLayout}.tsx
├─ components/ui/                 # preservar shadcn/Radix existente
├─ shared/
│  ├─ api/{client,query-keys}.ts
│  ├─ components/{StatusPill,EmptyState,ConfirmDialog}.tsx
│  ├─ lib/{money,date,phone,validation}.ts
│  └─ types/domain.ts             # única fonte de contratos
├─ features/
│  ├─ auth/{api,components,pages}/
│  ├─ patients/{api,components,hooks,pages,schemas}/
│  ├─ schedule/{api,components,hooks,pages,schemas}/
│  ├─ clinical/
│  │  ├─ anamnesis/{api,components,hooks,schemas}/
│  │  └─ evolutions/{api,components,hooks,schemas}/
│  ├─ odontogram/{api,components,hooks,lib,pages}/
│  ├─ treatment-plans/{api,components,hooks,lib,pages,schemas}/
│  ├─ finance/{api,components,hooks,lib,pages,schemas}/
│  └─ settings/{api,components,pages}/
├─ styles.css
└─ main.tsx
```

Cada feature expõe `index.ts` mínimo; páginas orquestram, componentes não contêm fetch/regra pesada, `lib` contém regras puras. Não criar `src/pages` paralelo nem manter `src/data/store.tsx` como barramento global.

## Rotas — `react-router-dom`

| Rota | Elemento / função | Layout/acesso |
|---|---|---|
| `/login` | `LoginPage` | público |
| `/` | `<Navigate to="/agenda" replace />` | autenticado |
| `/agenda` | `SchedulePage` | `AppLayout`; papéis internos |
| `/pacientes` | `PatientListPage` | `AppLayout` |
| `/pacientes/novo` | `PatientFormPage` | `AppLayout` |
| `/pacientes/:patientId` | redirect para `prontuario` | `PatientLayout` + alertas |
| `/pacientes/:patientId/prontuario` | `AnamnesisForm` + `SOAPTimeline` | clínico |
| `/pacientes/:patientId/odontograma` | `OdontogramPage` | clínico |
| `/pacientes/:patientId/planos` | `TreatmentPlanListPage` | equipe autorizada |
| `/pacientes/:patientId/planos/:planId` | `TreatmentBudgetBuilder` | dentista/gestor habilitado |
| `/financeiro` | `FinanceDashboard` + receber/caixa | recepção/gestor |
| `/configuracoes` | usuários, papéis e cadeiras | gestor |
| `/orcamentos/:planId/imprimir` | `BudgetPrintView` | `PrintLayout`; autenticado |

`RequireAuth` + `RequirePermission` protegem UI, mas API aplica RBAC. `PatientLayout` resolve uma vez paciente/anamnese vigente e disponibiliza contexto às rotas filhas.

## Componentes críticos — criar do zero

| Componente | Contrato/responsabilidade |
|---|---|
| `<ScheduleGrid />` | Slots/dia/semana; seleção; overlap visual; colunas dentista/cadeira |
| `<AppointmentDialog />` | Criar/remarcar/transicionar; revalidação e erros de conflito |
| `<WhatsAppConfirmButton />` | E.164 + `wa.me` + template seguro; não confirma sozinho |
| `<CriticalAlertsBar />` | Deriva alertas da anamnese vigente; sticky; texto/ícone |
| `<AnamnesisForm />` | Rascunho rápido; tri-state; alergias/medicações estruturadas; versionamento |
| `<SOAPTimeline />` | Cronologia/autoria; adendo sem mutar original |
| `<OdontogramCanvas />` | **SVG**, não bitmap; FDI, seleção dente/face, estados e histórico |
| `<ToothFDI />` / `<FaceSelector />` | Geometria e eventos acessíveis; labels `L/P` e `O/I` resolvidos por dente |
| `<OdontogramLegend />` | Cor + hachura/ícone + texto; navegação por teclado |
| `<TreatmentBudgetBuilder />` | Itens do odontograma/manuais; preço, desconto, parcelas e status |
| `<BudgetPrintView />` | A4 limpo; CSS `@media print`; `window.print()` |
| `<InstallmentEditor />` | Datas/quantidade; divisão exata em centavos; prévia reconciliada |
| `<ReceivablesTable />` / `<CashflowTable />` | Pendente por vencimento vs. realizado por pagamento |

## Reuso e limpeza

- Reusar `components/ui/*`, tokens, `cn`, React Query, RHF/Zod e layout visual; adaptar `StatusPill` pelas unions.
- `PatientShell` substitui `TutorShell`; `EquipeShell` vira `AppLayout` com menu por permissão.
- Não criar odontograma com 52 imagens estáticas nem copiar componente por dente; geometria data-driven por FDI.
- Remover imports/rotas/slices Vet após migração; `routeTree.gen.ts` deixa de existir com o router antigo. Preservar API/server útil, se houver, sem acoplar páginas.
