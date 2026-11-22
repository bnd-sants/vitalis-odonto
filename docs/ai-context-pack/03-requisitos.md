# 3. Requisitos Funcionais & Regras de Negócio

> IDs: `AG` agenda; `PR` prontuário; `OD` odontograma; `OR` orçamento; `FI` financeiro. Toda regra vale por `clinic_id`.

## 3.1 Agenda Inteligente — por cadeira e dentista

“Inteligente” = disponibilidade + prevenção de conflito; **sem IA**.

| ID | Requisito / regra |
|---|---|
| AG-01 | Grade dia/semana, colunas por dentista ou cadeira; filtros combináveis; slot inicial de 30 min, duração editável em passos de 15 min. |
| AG-02 | Criar/remarcar exige `patient_id`, `dentist_id` dentista ativo/CRO, `chair_id` ativa, `starts_at < ends_at`; todos da mesma clínica. |
| AG-03 | Intervalos `[starts_at, ends_at)` não podem sobrepor **outro agendamento ocupante** do mesmo dentista **nem** da mesma cadeira. Pré-checagem na UI; constraint/transação no servidor é autoridade. |
| AG-04 | Ocupantes: `agendado/confirmado/em_atendimento`. `cancelado/faltou` libera; `concluido` não pode estar no futuro. |
| AG-05 | Fluxo: `agendado → confirmado → em_atendimento → concluido`; `agendado|confirmado → faltou|cancelado`. `cancelado` preserva histórico; `arrived_at` registra chegada sem criar status extra. |
| AG-06 | Ações rápidas: confirmar, iniciar, concluir, marcar falta, cancelar, remarcar; toda mutação revalida conflito/permissão. |
| AG-07 | Destinatário: `guardian.phone_e164` para menor/incapaz; senão `patient.phone_e164`. Normalizar E.164 e abrir `https://wa.me/<digitos>?text=<encodeURIComponent(mensagem)>` em nova aba. |
| AG-08 | Adulto: “Olá, {primeiro_nome}. Sua consulta na {clinica} está agendada para {data} às {hora}, com {dentista}. Responda SIM para confirmar.” Menor/incapaz: iniciar “Olá, {responsavel}. A consulta de {paciente} ...”. Sem dados clínicos; abrir link ≠ enviar/confirmar. Registrar no máximo `whatsapp_clicked_at`. |

## 3.2 Prontuário & Anamnese

| ID | Requisito / regra |
|---|---|
| PR-01 | `CriticalAlertsBar` fixa no topo de toda rota clínica: **alergias, hipertensão, diabetes, anticoagulantes, gestante**; texto + ícone, detalhe ao expandir. |
| PR-02 | Alertas derivam da anamnese vigente, nunca de campo duplicado no paciente. `desconhecido` ≠ `nao`; exibir “não informado” e pendência de anamnese. |
| PR-03 | Anamnese rápida: queixa, histórias médica/odontológica, alergias `substância/reação/ativo`, medicamentos `nome/dose/ativo`, condições `sim/nao/desconhecido`, gestação `sim/nao/nao_se_aplica/desconhecido`, observações. Em odontopediatria, responsável é fonte das respostas e contato operacional. |
| PR-04 | Nova revisão incrementa `version` e troca a vigente atomicamente; versões anteriores permanecem legíveis. Autor/data obrigatórios; apenas dentista valida conteúdo clínico. |
| PR-05 | Timeline de evoluções por `created_at` descendente; SOAP em quatro campos separados; autor dentista, paciente e clínica obrigatórios; `appointment_id` compatível quando presente. |
| PR-06 | Evolução é imutável; correção cria adendo com `supersedes_id`, preservando original. Sem excluir histórico ou editar retroativamente. |

## 3.3 Odontograma Interativo — FDI

| ID | Requisito / regra |
|---|---|
| OD-01 | FDI permanente: quadrantes 1–4/dentes 1–8 (`11–18 … 41–48`); decíduos: quadrantes 5–8/dentes 1–5 (`51–55 … 81–85`). Rejeitar códigos intermediários inexistentes; permitir dentição mista. |
| OD-02 | Faces persistidas: `V`, `L/P`, `M`, `D`, `O/I`. UI resolve `P` nos quadrantes 1/2/5/6 e `L` nos 3/4/7/8; `O` em posteriores (último dígito 4–8), `I` em anteriores (1–3). |
| OD-03 | `cariado/restaurado` exigem ≥1 face; `ausente/implante/canal_endodontia` usam `whole_tooth=true` e `faces=[]`. Não usar face nula ambígua. |
| OD-04 | Múltiplos achados por dente/face; canal + restauração podem coexistir. `higido` encerra achados incompatíveis no escopo; `restaurado` encerra `cariado` no mesmo escopo; tudo com autor/data/histórico. |
| OD-05 | `procedimento_planejado` é **overlay** de `treatment_items`; não sobrescreve o diagnóstico. Aprovar orçamento não conclui procedimento. |
| OD-06 | “Adicionar ao plano” cria item em rascunho ligado por `odontogram_record_id`, copiando FDI/faces. Concluir item exige evolução/confirmação clínica e atualiza estado somente após confirmação do dentista. |
| OD-07 | SVG interativo, teclado, tooltip/legenda textual e hachura/ícone além da cor; selecionar dente inteiro ou faces sem precisão de mouse obrigatória. |

### Estados visuais

| Estado | Render mínimo |
|---|---|
| `higido` | Neutro/contorno |
| `cariado` | Vermelho + padrão |
| `restaurado` | Azul + padrão |
| `ausente` | Cinza + X no dente |
| `canal_endodontia` | Roxo + traço radicular |
| `implante` | Cinza-escuro + ícone de implante |
| `procedimento_planejado` | Contorno/hachura âmbar tracejada |

## 3.4 Orçamento & Plano de Tratamento

| ID | Requisito / regra |
|---|---|
| OR-01 | `TreatmentBudgetBuilder` recebe itens do odontograma e procedimentos sem dente (ex.: profilaxia); item guarda código/nome/preço snapshot, quantidade inteira >0 e FDI/faces quando aplicável. |
| OR-02 | Somente `rascunho` edita itens/preços/desconto. `subtotal_cents = Σ(quantity × unit_price_cents)`; `0 ≤ discount_cents ≤ subtotal`; `total_cents = subtotal − discount`; recalcular no servidor. |
| OR-03 | Fluxo exclusivo: `rascunho → aprovado → em_execucao → concluido`. Inicia execução no primeiro item realizado; conclui com ≥1 item ativo e todos os itens não cancelados concluídos, independentemente do pagamento. |
| OR-04 | Aprovar exige ≥1 item ativo, totais válidos, dentista e `approved_by/at`; congela snapshot e gera parcelas **na mesma transação**. Operação idempotente contra duplo clique/retry. |
| OR-05 | Revisão posterior cria novo rascunho; não alterar plano aprovado. Cancelamento de item não apaga vínculo/histórico. |
| OR-06 | `BudgetPrintView` A4 limpa: clínica, paciente, dentista/CRO, emissão/validade, itens/FDI/faces, subtotal/desconto/total, parcelas e assinaturas; `window.print()` → PDF, sem dados de navegação. |
| OR-07 | Recepcionista visualiza próximos itens `planejado/em_execucao` para agendar a etapa, sem editar clínica/preços; cancelados/concluídos não entram nessa fila. |

## 3.5 Financeiro Básico — Fluxo de Caixa

| ID | Requisito / regra |
|---|---|
| FI-01 | Aprovação gera uma `transaction` de receita **pendente por parcela**, ligada a `patient_id/treatment_plan_id`; `installment_no/count`, vencimento e valor obrigatórios. Entrada, se houver, é parcela 1 com vencimento acordado, sem campo/tabela extra. |
| FI-02 | Divisão inteira: `base = total div n`; `resto = total mod n`; as primeiras `resto` parcelas recebem +1 centavo; `Σ parcelas = total_líquido`; `n ≥ 1` e vencimentos crescentes. |
| FI-03 | Baixa **integral** da parcela: `status=pago` exige `paid_at` + `payment_method=pix|cartao|dinheiro`. PIX/cartão só após confirmação externa; sem gateway na v1. |
| FI-04 | Entrada/saída manual exige descrição, categoria, valor >0, vencimento e autor; vínculo com paciente/plano/item é opcional para despesas avulsas. |
| FI-05 | Fluxo de caixa considera apenas `pago` por data local de `paid_at`; contas a receber considera `pendente` por `due_date`. Exibir entradas, saídas e saldo; pendente não entra no caixa realizado. |
| FI-06 | `cancelado` preserva registro e motivo; sem hard delete. Pagamento não altera status clínico do plano. Unique `(treatment_plan_id, installment_no)` impede parcelas duplicadas. |

## RBAC mínimo

| Ação | Dentista | Recepcionista | Gestor |
|---|:---:|:---:|:---:|
| Cadastro pacientes; agenda; WhatsApp | Próprios pacientes/atendimentos | Sim | Sim |
| Anamnese/SOAP/odontograma/planos clínicos | Editar/validar | Ler alertas operacionais; sem editar clínica | Clínica só se também dentista |
| Orçamento: visualizar/imprimir | Sim | Sim | Sim |
| Desconto/aprovação clínica | Sim | Não | Sim se também dentista |
| Contas a receber; baixa; saídas | Não por padrão | Sim | Sim |
| Usuários, cadeiras, cancelamentos financeiros | Não | Não | Sim |

## Transversais obrigatórios

- `strict TS` + Zod nas fronteiras; enum/labels centralizados; nenhum `Record<string, unknown>` para domínio.
- `clinic_id` + FKs compostas impedem vínculos cross-tenant; servidor valida auth/RBAC, totais, conflitos e idempotência.
- `created_by/at` (ou autor equivalente) nas mutações de domínio e `updated_at` quando mutável; conteúdo clínico assinado e histórico financeiro não são apagados.
- Minimizar dados sensíveis; HTTPS, backup e controle de sessão antes do go-live; nunca logar anamnese/CPF/telefone.
- Testes: overlap/constraint, FDI/faces, alertas, transições, centavos/parcelas, RBAC/tenant e fluxo ponta a ponta.
