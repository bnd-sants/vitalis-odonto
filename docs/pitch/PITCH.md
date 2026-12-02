# Pitch Audiovisual — Vitalis Odonto

> **Disciplina:** Sistemas Multimídia (Prof. Rodrigo Medeiros Costa — UNAMA)  
> **Vídeo final:** [`vitalis-odonto-pitch.mp4`](./vitalis-odonto-pitch.mp4)

---

## 1. Ficha Técnica do Vídeo

- **Título:** Vitalis Odonto — Gestão Clínica Odontológica Integrada
- **Duração:** `03:45` (`00:03:45.00`)
- **Contêiner:** `MP4`
- **Codec de Vídeo:** `H.264 (AVC, High, yuv420p)`
- **Codec de Áudio:** `AAC (LC, stereo, 48000 Hz, 160 kbps)`
- **Resolução / Proporção:** `1920 × 1080 (16:9)`
- **Taxa de quadros:** `30 fps`
- **Tamanho do arquivo:** `15,4 MB` (`16.115.340 bytes`)
- **Legendas:** Embutidas em Português (Brasil), revisadas pela equipe no Microsoft Clipchamp
- **Observação:** Arquivo comprimido para envio ao GitHub mantendo resolução `1920×1080` e legibilidade integral

---

## 2. Créditos

- **Equipe:**
  - **Bernardo Neto da Silva Santos** (Matrícula: `04154707`) — Desenvolvimento do sistema, roteiro, captura de tela e revisão técnica
  - **Bruno Rafael Nery Ferreira** (Matrícula: `041161964`) — Storyboard, edição/montagem, legendas e ficha técnica
  - **João Oberlim Lira Martins** (Matrícula: `04158466`) — Revisão de conteúdo, apoio à produção audiovisual e apresentação presencial
- **Orientação / Disciplina:** Prof. Rodrigo Medeiros Costa — Sistemas Multimídia (UNAMA)

---

## 3. Abertura Presencial (até 1 minuto — antes do vídeo)

> "Boa noite, professor e turma. Nossa equipe é formada por **Bernardo Neto da Silva Santos**, **Bruno Rafael Nery Ferreira** e **João Oberlim Lira Martins**, e hoje vamos apresentar o **Vitalis Odonto**, um sistema web de gestão clínica odontológica pensado para consultórios de 1 a 3 cadeiras.  
> O objetivo do projeto é eliminar o uso fragmentado de papel e planilhas, integrando agendamento, prontuário com alertas de segurança, odontograma interativo, visualizador de radiografias, orçamento e financeiro em um único fluxo.  
> No vídeo a seguir, mostramos o problema que motivou o sistema, uma animação explicando nossa proposta, uma demonstração prática aplicando conceitos de Sistemas Multimídia e os resultados que já validamos no protótipo."

---

## 4. Roteiro de Locução (`03:42` de fala)

### Bloco 1 (`0:00 – 0:40` · Áudio 1: `40s`) — Motivação e Problema
> "Imagine um consultório odontológico pequeno, com uma a três cadeiras, onde a recepção anota consultas em planilhas, o dentista registra a anamnese no papel e as radiografias ficam soltas em pastas no computador.  
> Nesse cenário, dois problemas acontecem o tempo todo: horários são marcados em duplicidade na mesma cadeira ou dentista, e informações críticas — como alergias, hipertensão ou uso de anticoagulantes — podem passar despercebidas antes de um procedimento.  
> Além disso, quando o paciente pede um orçamento, o dentista precisa recalcular tudo à mão e lançar os valores de novo no caixa. Foi exatamente essa fragmentação que motivou a criação do **Vitalis Odonto**."

### Bloco 2 (`0:41 – 1:11` · Áudio 2: `30s`) — Proposta e Animação do Fluxo
> "O **Vitalis Odonto** unifica toda a jornada da clínica em um único fluxo contínuo: da **agenda** ao **atendimento clínico**, passando pelo **odontograma**, **exames de imagem**, **orçamento** e **recebimento financeiro**.  
> Quem se beneficia diretamente são os **dentistas**, que ganham agilidade e segurança clínica com alertas visíveis o tempo todo; a **recepção** e os **gestores**, que evitam conflitos de cadeira e têm controle exato do caixa; e os próprios **pacientes**, que recebem um atendimento mais seguro e orçamentos claros para aprovação."

### Bloco 3 (`1:12 – 2:43` · Áudio 3: `1:31`) — Demonstração Prática + Conceitos de Sistemas Multimídia
> "Vamos ver o protótipo em funcionamento. Aqui no acesso rápido, conseguimos alternar entre os perfis de Dentista, Recepcionista e Gestor para validar o controle de permissões.  
> Na **Agenda**, a grade organiza consultas por dentista e por cadeira, bloqueando sobreposições e respeitando o tempo de higienização entre atendimentos. Para confirmar com o paciente, o botão de WhatsApp gera a mensagem pronta sem expor dados clínicos.  
> Ao abrir a ficha do paciente, uma barra fixa no topo destaca os **alertas críticos** derivados da anamnese vigente.  
> Aqui aplicamos diretamente conhecimentos de **Sistemas Multimídia** em três frentes principais.  
> Primeiro, gráficos vetoriais interativos em SVG: no **Odontograma FDI**, cada dente e cada face — vestibular, lingual ou palatina, mesial, distal e oclusal — são renderizados sem perda de nitidez, combinando cor, ícone e texto para acessibilidade. Ao marcar uma cárie no dente vinte e seis, enviamos o achado direto para o plano de tratamento.  
> Segundo, processamento visual de imagens digitais: na aba **Exames e Imagens**, anexamos radiografias e fotos intraorais e abrimos o **Negatoscópio** interativo, permitindo aplicar zoom, rotação, brilho, contraste e inversão de tons em tempo real para auxiliar na inspeção radiográfica.  
> E terceiro, visualização de dados e mídia paginada: o orçamento aprovado em A4 vai para impressão em PDF, gera parcelas exatas em centavos e alimenta os gráficos interativos do painel financeiro."

### Bloco 4 (`2:44 – 3:30` · Áudio 4: `46s`) — Evidências, Métricas e Melhoria Priorizada
> "No estado atual do projeto, já validamos a base técnica com **170 testes automatizados** em 39 suítes, cobrindo regras de conflito de agenda, notação FDI, cálculo exato em centavos sem erro de arredondamento, controle de acesso e negatoscópio.  
> Em um teste piloto com clínicas reais, pretendemos medir três indicadores: redução de erros de sobreposição na agenda, tempo médio para gerar e aprovar um orçamento a partir do odontograma e agilidade na consulta de exames.  
> Como **próxima melhoria priorizada**, vamos conectar o sistema ao banco persistente em **PostgreSQL com Row Level Security** — cujo schema relacional já está modelado no projeto — para substituir o modo em memória, habilitar autenticação individual em produção e armazenar imagens clínicas na nuvem."

### Bloco 5 (`3:31 – 3:57` · Áudio 5: `15s` + cartela final) — Encerramento, Convite e Créditos
> "O **Vitalis Odonto** transforma dados clínicos dispersos em segurança para o paciente e previsibilidade para o consultório.  
> Convidamos você a explorar o código, a documentação técnica e o protótipo completo no nosso repositório do GitHub. Muito obrigado!"

---

## 5. Storyboard (Cena a Cena)

| Cena | Tempo | Duração | O que aparece na tela | Rótulos / Sinalização na tela | Áudio / Narração |
|---|---:|---:|---|---|---|
| **1** | `0:00–0:10` | 10s | Cena de abertura gerada no **Google Veo** a partir de imagem clínica, introduzindo o cenário do consultório. | Título de abertura | Áudio 1 (`0:00–0:10`) |
| **2** | `0:10–0:40` | 30s | Cards animados apresentando os 3 problemas: conflito na agenda, risco clínico no papel e retrabalho no caixa. | `Conflito na Agenda`, `Risco Clínico`, `Retrabalho no Caixa` | Áudio 1 (`0:10–0:40`) |
| **3** | `0:41–1:11` | 30s | Animação do fluxo único **Vitalis Odonto** conectando: *Agenda → Prontuário → Odontograma → Imagens → Orçamento → Caixa & BI* + públicos beneficiados. | Rótulos das 6 etapas + Dentistas, Recepção & Gestores, Pacientes | Áudio 2 (`30s`) |
| **4** | `1:12–1:40` | 28s | Telas do sistema: troca rápida de perfil RBAC + Agenda por dentista e cadeira + botão WhatsApp. | `SIMULAÇÃO: Modo DEMO em memória` e `SIMULAÇÃO: Link manual wa.me` | Áudio 3 (`0:00–0:28` do áudio) |
| **5** | `1:40–2:08` | 28s | Telas do sistema: Prontuário com barra fixa de alertas críticos + Odontograma Interativo FDI (SVG). | `Gráficos Vetoriais Interativos (SVG FDI)` | Áudio 3 (`0:28–0:56` do áudio) |
| **6** | `2:08–2:31` | 23s | Tela do sistema: aba Exames & Imagens com visualizador **Negatoscópio** (zoom, rotação, brilho, contraste e inversão). | `Processamento Visual de Imagem (Negatoscópio)` | Áudio 3 (`0:56–1:19` do áudio) |
| **7** | `2:31–2:43` | 12s | Telas do sistema: Planos & Orçamentos (A4) e Painel Financeiro BI (`Recharts`). | `DataViz (Recharts) + Impressão A4` | Áudio 3 (`1:19–1:31` do áudio) |
| **8** | `2:44–3:30` | 46s | Painel animado de evidências: `170 testes` em `39 suítes`, cálculo em centavos, indicadores do piloto e próxima melhoria (`PostgreSQL + RLS`). | `170 testes`, `0 erros de arredondamento`, `PostgreSQL + RLS` | Áudio 4 (`46s`) |
| **9** | `3:31–3:57` | 26s | Cartela final com logo **Vitalis Odonto**, convite ao repositório e créditos da equipe (Bernardo, Bruno e João) + UNAMA. | `Vitalis Odonto — Sistemas Multimídia (UNAMA)` + Créditos | Áudio 5 (`15s` + encerramento) |

---

## 6. Declaração de Uso de IA na Produção

| Etapa | Ferramenta | Prompt ou Comando Utilizado | Trecho Incorporado | Revisão Feita pela Equipe |
|---|---|---|---|---|
| **Roteiro / Storyboard** | Antigravity (Gemini) | Estruturação de roteiro de pitch (~4 min) e storyboard cena a cena com base nas funcionalidades reais do Vitalis Odonto | Roteiro completo de locução e tabela de storyboard | Revisão dos tempos, adaptação para equipe de 3 integrantes e alinhamento com as telas capturadas |
| **Abertura em vídeo (10s)** | Google Veo | Geração de cena em 16:9 a partir de imagem clínica para abertura do problema no consultório | Primeiros `10s` da abertura (`0:00–0:10`) | Seleção do clipe, silenciamento de áudio ambiente e integração antes dos cards animados |
| **Animação de fluxo e cenas** | Antigravity (Gemini) — Estúdio HTML/SVG 16:9 | Geração de cenas animadas em SVG/CSS em 16:9 sincronizadas com a duração de cada bloco e selos de trecho simulado | Cenas de problema, fluxo integrado, demonstração com prints reais, evidências e créditos | Inserção manual das capturas reais do sistema (`Print 1..6`), validação dos rótulos de simulação e captura em `1920×1080` |
| **Narração (voz sintética)** | Microsoft Clipchamp — Conversor de texto em fala (voz **Thalita**, Português Brasil) | Textos dos 5 blocos do roteiro adaptados para leitura natural em pt-BR (pausas com reticências, números por extenso e sem marcações de cena) | Faixa de locução completa (`03:44`) | Remoção de marcações entre colchetes, ajuste de pausas/pronúncia (`vinte e seis`, `cento e setenta`) e sincronização na linha do tempo |
| **Legendas** | Microsoft Clipchamp — Legendas automáticas | Geração automática de legendas em Português (Brasil) a partir da faixa de narração | Legendas embutidas durante os `03:45` do vídeo | Revisão manual completa dos termos técnicos (`Vitalis Odonto`, `FDI`, `Negatoscópio`, `Anamnese`, `SOAP`, `PostgreSQL`, `RLS`) |
