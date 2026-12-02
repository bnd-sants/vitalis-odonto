# Vitalis Odonto

Sistema de gestão clínica odontológica desenhado para consultórios de 1 a 3 cadeiras, unificando o fluxo **`agenda → atendimento → prontuário & odontograma → exames & imagens → orçamento → recebimento`**.

---

## Módulos implementados

- **Autenticação & RBAC (`src/features/auth`):** perfis combináveis de **Dentista** (com validação de CRO), **Recepcionista** e **Gestor**, protegendo rotas e ações na interface.
- **Agenda Pro (`src/features/schedule`):** grade por dentista ou por cadeira, prevenção de conflitos de horário, bloqueios recorrentes, tempo de higienização (*turnover*), buscador automático de horários livres, fila de espera e disparo manual de confirmação via WhatsApp (`wa.me`) sem expor dados clínicos.
- **Pacientes 360° (`src/features/patients`):** cadastro com responsável condicional para menores/incapazes, normalização de telefone E.164, etiquetas operacionais, abas de aniversariantes e retornos pendentes e busca global rápida (`Ctrl+K`).
- **Prontuário & Anamnese (`src/features/clinical`):** barra fixa de alertas críticos (`CriticalAlertsBar`) derivada da anamnese vigente (diferenciando `"não"` de `"não informado"`), versionamento histórico de anamnese e evoluções **SOAP** imutáveis com suporte a adendos.
- **Odontograma Interativo FDI (`src/features/odontogram`):** odontograma vetorial **SVG** data-driven (dentição permanente, decídua e mista), seleção por dente inteiro ou faces (`V`, `L/P`, `M`, `D`, `O/I`), navegação por teclado e envio direto de achados para o orçamento.
- **Exames & Imagens Clínicas (`src/features/imaging`):** upload de radiografias e fotos intraorais vinculadas a dente FDI, com visualizador **Negatoscópio** interativo (zoom, rotação, inversão de tons, brilho, contraste e arquivamento lógico sem *hard delete*).
- **Orçamentos & Planos de Tratamento (`src/features/treatment-plans`):** catálogo editável de procedimentos, comparativo **A/B**, aprovação parcial, cálculo inteiro em centavos, divisão exata de parcelas e impressão limpa em **A4**.
- **Documentos Clínicos & Contratos (`src/features/documents`):** emissão e impressão A4 de receituários, atestados, TCLE e contratos respeitando RBAC.
- **Financeiro & BI (`src/features/finance`):** contas a receber, baixa integral (PIX, cartão e dinheiro), fluxo de caixa realizado, fechamento de caixa com auditoria de divergências, comissões de dentistas, painel BI com gráficos (`Recharts`) e exportação CSV.
- **Prótese / Laboratório (`src/features/prosthesis`):** quadro Kanban para acompanhamento de pedidos protéticos.
- **Oportunidades (`src/features/opportunities`):** painel de reconvocação e acompanhamento de pacientes sem retorno ou com orçamentos pendentes.
- **Configurações (`src/features/settings`):** gerenciamento de cadeiras (1–3 ativas com *turnover*), equipe/CRO/comissões, catálogo de procedimentos e política financeira da clínica.

---

## Stack tecnológica

- **Frontend:** React 19, TypeScript (`strict`), Vite 8, Tailwind CSS v4, Radix UI / shadcn/ui
- **Estado & Roteamento:** React Router DOM v7 (`code-splitting` por rota com `React.lazy`), TanStack React Query v5, Zustand
- **Formulários & Validação:** React Hook Form + Zod
- **Visualização & Testes:** Recharts, Lucide React, Vitest + Testing Library

---

## Como executar localmente

```bash
npm install
npm run dev
```

### Scripts disponíveis

| Comando | Descrição |
|---|---|
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run build` | Compila os artefatos de produção em `dist/` |
| `npm run preview` | Pré-visualiza o build de produção localmente |
| `npm test` | Executa a suíte de testes unitários e DOM (`vitest run`) |
| `npm run lint` | Executa o ESLint no projeto |
| `npx tsc --noEmit` | Valida a tipagem TypeScript sem emitir arquivos |

---

## Ambiente DEMO vs. Prontidão para Produção

Atualmente o aplicativo executa em modo **`demo-in-memory`** (`src/shared/api/client.ts`):
- Os módulos iniciam vazios para cadastro limpo em demonstração e os dados ficam apenas em memória durante a sessão do navegador.
- A tentativa de *go-live* em produção é bloqueada explicitamente por `assertGoLiveAllowed()` enquanto `IS_PRODUCTION_BACKEND_READY = false`.
- O schema relacional alvo para PostgreSQL com isolamento multi-tenant (`clinic_id`), `EXCLUDE USING gist` na agenda e políticas de **Row Level Security (RLS)** está documentado em [`docs/sql/0001_vitalis_odonto_schema.sql`](docs/sql/0001_vitalis_odonto_schema.sql).

### Perfis de demonstração (Login / Troca rápida RBAC)

- **Dra. Camila Rocha** (`camila.rocha@vitalis.demo`) — Dentista (`CRO-PA 4120`) + Gestor
- **Dr. Lucas Mendes** (`lucas.mendes@vitalis.demo`) — Dentista (`CRO-PA 5388`)
- **Ana Paula Costa** (`anapaula.costa@vitalis.demo`) — Recepcionista

---

## Pitch Audiovisual (Sistemas Multimídia — UNAMA)

- **Vídeo do Pitch (`1920×1080`, MP4 H.264/AAC):** [`docs/pitch/vitalis-odonto-pitch.mp4`](docs/pitch/vitalis-odonto-pitch.mp4)
- **Material de Produção (Roteiro, Storyboard, Ficha Técnica, Créditos e Declaração de IA):** [`docs/pitch/PITCH.md`](docs/pitch/PITCH.md)

---

## Documentação de arquitetura

Consulte o pacote completo em [`docs/ai-context-pack/README.md`](docs/ai-context-pack/README.md):
- [`01-produto.md`](docs/ai-context-pack/01-produto.md) — Visão de produto, escopo e critérios de aceite
- [`02-refatoracao.md`](docs/ai-context-pack/02-refatoracao.md) — Mapeamento e decisões de domínio
- [`03-requisitos.md`](docs/ai-context-pack/03-requisitos.md) — Regras de negócio (`AG`, `PR`, `OD`, `OR`, `FI`) e RBAC
- [`04-dados.md`](docs/ai-context-pack/04-dados.md) — Modelagem ER, contratos TypeScript e invariantes
- [`05-frontend.md`](docs/ai-context-pack/05-frontend.md) — Arquitetura frontend e rotas
