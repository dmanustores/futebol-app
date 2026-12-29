# ROPA — Registro Simplificado de Operações de Tratamento (LGPD Art. 37 / ATPP)

**Projeto:** Peneira FC (`Futebol-App`)  
**Controlador:** `DmanuStores/Peneira-FC` (Pessoa Física — regime ATPP, Res. CD/ANPD nº 2/2022, Art. 2º, I)  
**Canal de Privacidade (Res. CD/ANPD nº 2/2022, Art. 11):** WhatsApp `(14) 99615-8430` (`https://wa.me/5514996158430`)  
**Data:** 29/12/2026

> Baseado no modelo simplificado permitido para Agentes de Tratamento de Pequeno Porte (Res. CD/ANPD nº 2/2022, Art. 9º), distinguindo **exigência legal expressa** de **boa prática técnica recomendada**.

---

## 1. Registro das Atividades de Tratamento

| # | Atividade | Finalidade | Categorias de Dados | Base Legal (LGPD Art. 7º) | Compartilhamento / Operadores | Retenção | Segurança (Art. 46) |
|---|---|---|---|---|---|---|---|
| **1** | **Cadastro, autenticação e vínculo de conta** | Criar conta, autenticar sessões, permitir login via senha ou Google OAuth e vincular jogador ao grupo por convite | Nome, telefone (WhatsApp), e-mail opcional, `google_id`, hash da senha, cookie/hash de sessão, IP em RAM | **Execução de contrato / procedimentos preliminares** (Art. 7º, V); tentativa/login rate-limit: **Legítimo interesse** (Art. 7º, IX — prevenção a fraude/abuso) | Supabase (banco), Vercel (hospedagem), Google OAuth (quando escolhido pelo usuário) | Enquanto a conta estiver ativa; `sessoes` até 30 dias; `login_tentativas` 7 dias | `bcryptjs`, token SHA-256, cookie `httpOnly`/`secure`, rate-limit por IP e telefone, RLS |
| **2** | **Gestão de grupos, lista semanal, convidados e sorteio** | Organizar vagas titulares/suplentes, lista de convidados e balanceamento de times | Apelido, posição, estrelas (atribuídas pelo ADM), advertências, nome de convidado informado por membro | **Execução de contrato** (Art. 7º, V — prestação da funcionalidade solicitada) | Supabase, Vercel; apelidos visíveis aos membros do mesmo grupo (ou via comandos no grupo WhatsApp) | Jogos e inscrições até **90 dias** (`tick.ts`) | Segregação por `grupo_id`, checagem de papel no servidor (`ADM`/`Fiscal`) |
| **3** | **Pagamentos Pix, Mercado Pago, mensalidades e caixa mensal** | Conferir pagamento da rodada, prevenir comprovante duplicado, processar Pix/checkout via Mercado Pago, controlar mensalidades, caixa mensal e créditos | Valor, E2EID, data/hora Pix, nome do pagador extraído (`pagador_comprovante`), arquivo do comprovante Pix, IDs de pagamento/OAuth Mercado Pago | **Execução de contrato** (Art. 7º, V) e **prevenção a fraude** na validação; histórico financeiro resumido pode apoiar **exercício regular de direitos** (Art. 7º, VI) até 90 dias | Supabase Storage privado; Mercado Pago (quando conectado pelo ADM); Google Gemini / Groq / OpenRouter (validação por IA quando aplicável); `unpdf` local para PDFs | Arquivo do comprovante apagado **quarta-feira 23:59**; metadados financeiros até **90 dias** com o jogo | Bucket privado, URL assinada 30 min, HMAC-SHA256 no token de análise e no webhook Mercado Pago, RLS sem exposição pública |
| **4** | **Notificações Web Push e Bot WhatsApp** | Avisar abertura de lista, vagas, promoção de suplente, lembrete de pagamento e responder `!lista`, `!times`, `!pix`, `!local`, `!clima` no grupo | `endpoint`/`p256dh`/`auth` (Web Push), apelido e status de pagamento nas mensagens configuradas pelo ADM | **Consentimento** para Web Push no navegador (Art. 7º, I); **Execução de contrato / legítimo interesse** (Art. 7º, V/IX) nos avisos do grupo ativados pelo ADM | Serviços Web Push dos navegadores; hospedagem do Bot WhatsApp + WhatsApp/Meta | `push_subscriptions` excluídas no descadastro/autoexclusão | Chaves VAPID no servidor, anti-spam no bot, opção no grupo para desativar avisos |
| **5** | **Ranking, estatísticas e Carta do Jogador** | Exibir artilharia, assistências, presença, vitórias e carta compartilhável | Apelido, número da camisa, estatísticas de partidas (`estatisticas_rodada`) e preferência `mostrar_no_ranking` | **Execução de contrato** (Art. 7º, V), com controle de visibilidade (`mostrar_no_ranking`) e **anonimização** após exclusão | Supabase, Vercel | Mantidas **sem identificação pessoal** após exclusão de conta | Opt-out de ranking no `/perfil` |
| **6** | **Suporte (Feedbacks) e Radar de Erros** | Receber relatos de bugs/sugestões com print opcional e detectar falhas 500 ou erros de fluxo Pix | Usuário/grupo, mensagem, resumo gerado por IA, rotas recentes, `user_agent`, `viewport`, `pwa`, print de tela, nome/apelido em falhas Pix | **Legítimo interesse** (Art. 7º, IX — estabilidade e suporte) e **consentimento** no envio voluntário do relato/print | Supabase (banco/storage); Google Gemini (`resumo-ia.ts` para mensagens > 90 chars) | Resolvidos/ignorados e prints excluídos após **90 dias** | Sanitização de rotas e tokens técnicos (`sanitizarTextoTecnico`) |
| **7** | **Auditoria administrativa e segurança** | Registrar ações de ADM/Fiscal/Superadmin para rastreabilidade e segurança | `usuario_id`, `grupo_id`, `acao`, `antes`/`depois` (`jsonb`) | **Legítimo interesse** (Art. 7º, IX — segurança e responsabilização) e **cumprimento de obrigação legal** de segurança (Art. 46) | Supabase | `retencao_logs_dias` configurável por grupo (padrão **30 dias**, até 90) | Acesso restrito a ADM/Superadmin no servidor |
| **8** | **Direitos do titular (Exclusão / Anonimização / DSAR)** | Atender pedidos de exclusão imediata pelo usuário (`/api/me/excluir-conta`) ou Superadmin | IDs anonimizados, log da operação de exclusão/anonimização | **Cumprimento de obrigação legal** (Art. 7º, II c/c Art. 18 LGPD) | Supabase | Registro mínimo de auditoria da exclusão conforme prazo do grupo/sistema | Bloqueio imediato da conta e revogação de todas as sessões |

---

## 2. Avaliação de Alto Risco (Res. CD/ANPD nº 2/2022, Art. 4º)

Para que haja tratamento de **alto risco** (que afastaria as dispensas de ATPP e indicaria obrigatoriedade de RIPD), a Res. CD/ANPD nº 2/2022 exige o preenchimento **cumulativo** de ao menos **1 critério geral** E **1 critério específico**:

* **Critérios gerais:**
  1. *Larga escala:* o Peneira FC atende grupos de futebol amador organizados por convite restrito (`codigo_convite`), em escala comunitária/regional restrita — **não** caracteriza larga escala nacional/massiva nesta fase (reavaliar se atingir centenas de milhares de usuários ativos).
  2. *Impacto significativo a interesses e direitos fundamentais:* trata organização de peladas semanais e rateio entre amigos — **não** envolve crédito, saúde, vigilância pública ou restrição de direitos essenciais.
* **Critérios específicos:**
  * Uso pontual de IA para OCR antifraude em comprovante Pix (sem decisão automatizada excludente sem alternativa humana: ADM/Fiscal pode aprovar manualmente na lista ou no Financeiro) e ausência de coleta proposital de dados sensíveis (Art. 5º, II) ou direcionamento a menores.

**Conclusão técnica:** Sob premissa de pequeno porte (receita ≤ teto ATPP) e operação atual por grupos fechados, o app **enquadra-se preliminarmente como ATPP de baixo risco** (dispensado de Encarregado formal se mantiver canal dedicado de comunicação visível ao titular — Art. 11 Res. 2/2022 — e com prazos estendidos de DSAR/incidente). Caso o app cresça para grande escala comercial ou passe a cruzar perfis em escala, recomenda-se elaborar **RIPD preventivo**.

---

## 3. Triagem ECA Digital (Lei nº 15.211/2025 + Decreto nº 12.880/2026)

* **Categoria presumida pelo Guia ANPD:** O Peneira FC **não é** rede social aberta, jogo eletrônico, loja de aplicativos, conteúdo adulto nem plataforma de IA generativa aberta ao público.
* **Teste cumulativo do Art. 1º, parágrafo único (atratividade a menores + facilidade de acesso + risco relevante):**
  * Acesso ocorre mediante código de convite privado do grupo de futebol, voltado majoritariamente a jogadores adultos com pagamento via Pix.
  * **Enquadramento atual:** Não se caracteriza como serviço direcionado a crianças/adolescentes ou de alto risco juvenil (**N/A preliminar**, documentado).
  * **Boa prática recomendada (Fase 2):** Incluir aviso expresso em `/termos` declarando que o serviço destina-se a **maiores de 18 anos** (ou participação de adolescentes 14–17 exclusivamente sob ciência e supervisão de responsável legal no grupo presencial).
