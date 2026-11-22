# 1. Visão Geral & Escopo — Vitalis Odonto

## Resumo executivo

- **Problema:** substituir papel/planilhas e o protótipo Vet por um fluxo único `agenda → atendimento → odontograma → orçamento → recebimento`, evitando conflitos e perda de histórico.
- **Usuários:** `dentista` (clínica/planos), `recepcionista` (cadastro/agenda/recebimentos), `gestor` (equipe/cadeiras/financeiro); papéis combináveis no mesmo usuário.
- **Diferencial:** MVP enxuto para 1–3 cadeiras, com FDI por face, alertas clínicos sempre visíveis e orçamento originado no odontograma; `wa.me` manual, sem custo/complexidade de API.

## Premissas

| Dimensão | Decisão v1 |
|---|---|
| Operação | 1 `clinic_id`; 1–3 cadeiras; múltiplos dentistas; sem franquias |
| UI | pt-BR; desktop-first; responsiva; acessível por teclado e sem depender só de cor |
| Tempo/moeda | `America/Sao_Paulo`; intervalos ISO UTC; BRL persistido em centavos |
| Segurança | login individual; menor privilégio; `clinic_id` em toda consulta; registros clínicos/financeiros sem hard delete |
| Entrega real | Auth + API persistente + backup + HTTPS; protótipo em memória não é implantável |

## In-Scope vs. Out-of-Scope

| Capacidade | **In — v1 extensão** | **Out — backlog** |
|---|---|---|
| Cadastro | Paciente; responsável condicional; busca; usuários/papéis; 1–3 cadeiras | Portal/app do paciente; auto-cadastro público; multi-clínica/franquias |
| Agenda | Dia/semana; dentista + cadeira; duração; status; remarcação; conflito; `wa.me` manual | API WhatsApp/automação; chatbot; Google Agenda bidirecional; fila inteligente com IA |
| Clínica | Anamnese versionada; alertas; SOAP cronológico | Triagem por IA; telemedicina; assinatura digital; prescrição/atestado; galeria de exames/imagens |
| Odontograma | FDI permanente/decíduo; faces; 7 estados visuais; histórico; adicionar ao plano | Periodontograma; imagens 3D; laudos radiológicos; editor gráfico livre |
| Tratamento | Itens vinculados; catálogo local; desconto; entrada como parcela 1; status; impressão/PDF pelo navegador | Orçamento parcial; contratos complexos; prótese/laboratório; comissões; CRM |
| Financeiro | Contas a receber; baixa total de parcela; entradas/saídas; PIX/cartão/dinheiro; resumo diário | TISS/ANS; NF-e/NFS-e; boleto/gateway; conciliação bancária; DRE/contábil; pagamento parcial |
| Gestão | Dashboard operacional simples; permissões; trilha básica de autoria/data | Estoque avançado; campanhas; BI; relatórios customizáveis; multi-franquia |

## Critérios de aceite do MVP

1. Nenhum agendamento ativo sobrepõe dentista ou cadeira; concorrência não gera duplicidade.
2. Alertas da anamnese vigente aparecem em todas as telas clínicas do paciente.
3. Todo dente/face FDI válido mantém histórico; planejamento não apaga diagnóstico.
4. Plano aprovado, itens, desconto, parcelas e recebimentos reconciliam ao centavo.
5. Recepcionista não edita conteúdo clínico; usuário não acessa outro `clinic_id`.
