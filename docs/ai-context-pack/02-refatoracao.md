# 2. Mapeamento — Vitalis Vet → Vitalis Odonto

## Tradução de domínio e UI

| Entidade Original (Vet) | Nova Entidade (Odonto) | Mudanças de Campos/Regras | Impacto na UI (Vite/React) |
|---|---|---|---|
| `Tutor` | `Patient` + `Guardian?` | Paciente adulto é o titular; responsável só para menor/incapaz; telefone E.164; CPF opcional | `TutorShell` → `PatientShell`; formulário único com bloco responsável condicional |
| `Pet` / `animal` | **REMOVER** | Unificar nome/nascimento/contato em `patients`; eliminar espécie, raça, peso e `animal_id` | Remover cards/campos animais; paciente vira header único do prontuário |
| `Agendamento` | `Appointment` | `patient_id`, `dentist_id`, `chair_id`, `starts_at/ends_at`; impedir overlap | Reaproveitar grade/dialog; filtros por cadeira/dentista; ação WhatsApp |
| `Triagem` + motor de urgência | `Anamnesis` | Remover scores/sugestão IA; queixa, histórico, medicamentos e alertas; versões por paciente | Rotas `triagens`/`validacao` saem; `AnamnesisForm` + `CriticalAlertsBar` entram |
| `Prontuário` genérico | `Anamnesis` + `ClinicalEvolution` | SOAP `subjective/objective/assessment/plan`; autor/appointment; append-only | Abas Resumo/Anamnese/Evoluções; timeline descendente; sem edição destrutiva |
| `Exames` / `Diagnóstico` | `OdontogramRecord` | FDI + faces + estado + histórico; sem catálogo laboratorial veterinário | `OdontogramCanvas` substitui telas de exames no fluxo principal |
| `Receita` / solicitação | `TreatmentPlan` + `TreatmentItem` | Procedimento, dente/face, preço snapshot, desconto, status, parcelas | `TreatmentBudgetBuilder` + `BudgetPrintView`; receituário fica no backlog |
| `Unidade` / `Leito` | `Clinic` + `Chair` | Clínica única; 1–3 cadeiras ativas; sem internação/alta/óbito | Remover internações/unidade móvel; agenda ganha colunas de cadeiras |
| `Vet` / `Médico` | `User` com `roles` | Dentista exige CRO; papéis `dentista/recepcionista/gestor` combináveis | `RoleSwitcher` de demo → auth/RBAC real; menu por permissão |
| `Estoque` / `Internacao` / `Laboratorio` | **REMOVER DA V1** | Sem tabelas, seeds ou slices relacionados no bundle Odonto | Remover rotas/menu/imports; não manter páginas “fantasma” |
| `src/data/types.ts` + store monolítico | `shared/types/domain.ts` + repositories | Tipos normativos; React Query para servidor; Zustand só para UI | Imports migrados por feature; sem `Record<string, unknown>` clínico |
| UI `shadcn/Radix` + design tokens | **REUSAR** | Apenas nomes, ícones, status e tokens semânticos novos | Manter `Button/Dialog/Form/Table/Calendar`; refinar `StatusPill` e shell |

## Mapa de status do agendamento

| Legado | Novo |
|---|---|
| `pendente` | `agendado` |
| `confirmado` | `confirmado` |
| `check-in` | `confirmado` + `arrived_at` |
| `em-atendimento` | `em_atendimento` |
| `concluido` | `concluido` |
| `falta` | `faltou` |
| `cancelado` | `cancelado`; preservar histórico |

## Arquivos reais verificados

| Atual | Destino |
|---|---|
| [types.ts](../../src/data/types.ts): `Triagem`, `Agendamento`, SOAP genérico | Substituir por contratos de [04 — Dados](04-dados.md) |
| [store.tsx](../../src/data/store.tsx): slices tutor/triagem/prontuário/estoque | Dividir por feature; adapter demo isolado; React Query |
| [agenda.tsx](../../src/routes/_equipe.painel.agenda.tsx): grade e dialogs reutilizáveis | `features/schedule`; regras de cadeira/conflito |
| [ficha.$id.tsx](../../src/routes/_equipe.painel.ficha.$id.tsx): formulário clínico monolítico | Separar anamnese, SOAP, odontograma e planos |
| [router.tsx](../../src/router.tsx): TanStack Router file-based | Migrar para `react-router-dom` conforme [05 — Frontend](05-frontend.md) |

## Estratégia de migração

1. Criar contratos/adapters e shell-alvo; manter legado compilando até cada fatia assumir sua rota.
2. Migrar na ordem: **base/pacientes → agenda → prontuário/odontograma → planos → financeiro**.
3. Após zero imports do legado na fatia, remover arquivos, seeds, menus e dependências órfãs; não converter automaticamente dados Vet demo em pacientes reais.
4. Não coexistir dois routers ou duas fontes de estado no fluxo final; não renomear labels sem migrar regras.
