# 6. Prompts Atômicos de Execução

> Ordem obrigatória: **01 → 02 → 03 → 04 → 05**. Executar um por vez no mesmo branch; revisar diff antes do próximo. Caminhos relativos à raiz do repo.

## Prompt 01 — Fundação + Pacientes

```text
Migre o Vitalis Vet para Vitalis Odonto somente na fatia BASE/PACIENTES.
Leia: docs/ai-context-pack/{README,01-produto,02-refatoracao,04-dados,05-frontend}.md; package.json; src/data/types.ts; src/router.tsx. Não leia node_modules nem outros módulos.
Tarefa: (1) criar shared/types/domain.ts exatamente conforme o pack, helpers money/date/phone e schemas Zod; (2) estrutura feature-based + AppLayout/PatientLayout; (3) migrar o shell para react-router-dom com providers React Query, RequireAuth/RequirePermission e rotas base; (4) pacientes: listar/buscar/criar/editar, responsável condicional e repository desacoplado; (5) configurar teste de regras puras se ainda ausente.
Restrições: reutilizar shadcn/Radix; strict TS; Zustand só UI; sem localStorage para dados reais; não implementar agenda/odontograma/financeiro; manter legado fora das novas rotas até sua remoção segura; seeds apenas fictícios.
Aceite: FDI, Cents, telefone e responsável testados; rotas /agenda (placeholder), /pacientes, /pacientes/novo e /pacientes/:patientId/* funcionais; lint/build/testes verdes. Entregue diff resumido + limitações + arquivos legados ainda referenciados; não prossiga ao próximo módulo.
```

## Prompt 02 — Agenda por Dentista/Cadeira

```text
Implemente somente AGENDA no Vitalis Odonto, sobre a base da etapa anterior.
Leia: docs/ai-context-pack/03-requisitos.md (AG + RBAC), 04-dados.md (Appointment/constraints), 05-frontend.md (schedule/rotas), src/features/patients e a agenda legada indicada em 02-refatoracao.md. Não reescanear o repo inteiro.
Tarefa: ScheduleGrid dia/semana, AppointmentDialog criar/remarcar, filtros dentista/cadeira/status, duração, ações de status e WhatsAppConfirmButton. Implementar repository/API com autoridade de conflito para intervalos [start,end) por dentista E cadeira, transição de status e mesma clínica; UI apenas pré-valida. Migrar status legados conforme 02-refatoracao.md.
Restrições: wa.me manual com encodeURIComponent e sem dados clínicos; abrir link não confirma; cancelado/faltou preserva histórico; não criar Google Agenda, API WhatsApp ou IA; não duplicar tipos.
Aceite: testes para adjacência sem overlap, overlap dentista/cadeira, concorrência/constraint, status, destinatário adulto/responsável e URL WhatsApp; navegação e dialogs responsivos/acessíveis; lint/build/testes verdes. Pare após resumo + riscos do adapter de persistência.
```

## Prompt 03 — Prontuário + Odontograma FDI

```text
Implemente somente PRONTUÁRIO + ODONTOGRAMA usando os contratos existentes.
Leia: docs/ai-context-pack/03-requisitos.md (PR/OD), 04-dados.md (Anamnesis/ClinicalEvolution/OdontogramRecord), 05-frontend.md (componentes), e a ficha clínica legada apontada em 02-refatoracao.md.
Tarefa: PatientLayout com CriticalAlertsBar derivada da anamnese vigente; AnamnesisForm tri-state/versionado; SOAPTimeline com adendos; OdontogramCanvas em SVG data-driven, ToothFDI/FaceSelector/Legend, dentição permanente+decídua, faces, estados/histórico e ação “Adicionar ao plano” emitindo item preliminar tipado. Implementar regras puras de resolução FDI, faces e condições ativas no domínio.
Restrições: desconhecido ≠ não; planejamento é overlay, nunca apaga diagnóstico; sem imagens por dente, canvas bitmap ou edição destrutiva; recepção não edita clínica; não construir orçamento nesta etapa.
Aceite: testes de códigos inexistentes (56, 86, 19) e válidos (16, 55), P/L/O/I, escopo inteiro/face, coexistência canal+restauração, alertas, versões e adendo; fluxo navegável por teclado com texto além de cor; lint/build/testes verdes. Pare após diff + decisões de UI.
```

## Prompt 04 — Plano, Orçamento e Parcelas

```text
Implemente somente PLANO DE TRATAMENTO/ORÇAMENTO, consumindo a ação da etapa 03.
Leia: docs/ai-context-pack/03-requisitos.md (OR + FI-01/02), 04-dados.md (Treatment*/Transaction/constraints), 05-frontend.md (TreatmentBudgetBuilder/Print).
Tarefa: TreatmentBudgetBuilder com itens odontograma/manuais, catálogo local, snapshots, quantidade/preço/desconto em Cents, status de plano/item, InstallmentEditor (entrada = parcela 1), BudgetPrintView A4 e lista de próximos itens pendentes para recepção agendar. Criar funções puras calculateTotals e buildInstallments; aprovação no repository/API deve validar, congelar, registrar approved_by/at e gerar parcelas atomicamente com chave idempotente/unique.
Restrições: só rascunho edita; servidor recalcula; nunca float; primeiras parcelas absorvem o resto da divisão; aprovar não conclui tratamento; pagamento não muda status clínico; revisão cria novo rascunho; não construir dashboard financeiro.
Aceite: testes de total/desconto, resto em centavos, n=1 e múltiplas parcelas, transições, item concluído com evolução, retry sem duplicar e impressão sem navegação; fluxo odontograma→plano→prévia de parcelas íntegro; lint/build/testes verdes. Pare após resumo + limitações.
```

## Prompt 05 — Financeiro + Fechamento da Migração

```text
Finalize FINANCEIRO e a integração do MVP; não expanda escopo.
Leia: docs/ai-context-pack/{01-produto,02-refatoracao}.md, 03-requisitos.md (FI/RBAC/transversais), 04-dados.md (Transaction), 05-frontend.md (finance/cleanup).
Tarefa: ReceivablesTable com filtros/vencimento e baixa integral pix/cartao/dinheiro; entradas/saídas manuais; CashflowTable e totais diários por paid_at local; cancelamento financeiro auditável; integração aprovação→parcelas→baixa. Depois remover código/rotas/seeds Vet sem imports e dependências órfãs comprovadas. Executar revisão final de tenant, RBAC, dados sensíveis e rotas.
Restrições: pendente não entra no caixa realizado; sem hard delete, gateway, boleto, TISS, estoque ou pagamento parcial; não apagar API útil nem trocar arquitetura; adapter in-memory deve permanecer marcado DEMO e bloquear go-live.
Aceite: testes de caixa, baixa obrigatória, cancelamento, tenant/RBAC e fluxo agenda→clínica→plano→parcela→recebimento; reconciliação total ao centavo; lint/build/testes completos verdes. Entregue mapa de arquivos removidos, cobertura dos 5 módulos, limitações e checklist de Auth/API persistente/backup/HTTPS para implantação; não declare produção sem esses requisitos.
```
