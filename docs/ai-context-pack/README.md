# Vitalis Odonto — AI Context Pack

| Metadado | Valor |
|---|---|
| Status | Normativo para o MVP v1 |
| Produto | Vitalis Odonto; clínica única; 1–3 cadeiras; pt-BR; BRL |
| Stack-alvo | React + Vite + TypeScript strict + Tailwind; `react-router-dom`; React Query |
| Persistência | API + banco relacional; provider livre; adapters `Repository`; in-memory/localStorage **somente demo** |
| Convenções | DB/API `snake_case`; TS `PascalCase`/`camelCase` nas funções; IDs UUID; dinheiro `int cents`; datas ISO |
| Precedência | Este pack > convenções genéricas da IA; não ampliar escopo sem ADR; ausência de backend bloqueia go-live |

## Mapa modular

| Página | Conteúdo | Carregar para |
|---|---|---|
| [01 — Produto](01-produto.md) | Visão, usuários, In/Out | qualquer decisão de escopo |
| [02 — Refatoração](02-refatoracao.md) | Vet → Odonto; legado real | migração/remoção de código |
| [03 — Requisitos](03-requisitos.md) | RF/RN; 5 módulos; RBAC | implementação/testes |
| [04 — Dados](04-dados.md) | ER; contratos TS; invariantes | frontend/API/DB |
| [05 — Frontend](05-frontend.md) | Pastas; rotas; componentes; estado | arquitetura React |
| [06 — Prompts](06-prompts.md) | 5 execuções sequenciais | IDE de código |

## Protocolo de contexto para IAs

1. Ler somente o índice + páginas exigidas pela tarefa; nunca `node_modules`.
2. Reutilizar [04 — Dados](04-dados.md) como única fonte de tipos; não criar enums/interfaces paralelos.
3. Implementar uma fatia vertical por vez; validações no cliente para UX e no servidor/repositório como autoridade.
4. Não inserir dados reais em seeds, testes, logs, prints ou mensagens WhatsApp.
5. Entregar `lint` + `build` + testes focados; declarar limitações, sem simular integrações.

## Evidência local

- [Codental](../../ref-codental.md): agenda por dentista/cadeira, confirmação manual WhatsApp, prontuário, anamnese, orçamento e financeiro.
- [OdontoNexo](../../ref-odontonexo.md): odontograma por face, anamnese, remarcação, orçamento com entrada/parcelas e fluxo de caixa; IA, WhatsApp automático, assinatura e régua de cobrança → backlog.
- [Santé](../../ref-sante.md): arcada permanente/decídua/mista, plano originado no odontograma, status por item, contato do responsável e catálogo compartilhado; IA, CRM, NFS-e, gateway e campanhas → backlog.
- [Simples Dental](../../ref-simplesdental.md) e [Clinicorp](../../ref-clinicorp.md): anexos 404; **substituídos como benchmarks pelas duas fontes acima**.
