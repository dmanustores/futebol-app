# Data Map — Inventário de Dados Pessoais e Terceiros

**Projeto:** Peneira FC (`Futebol-App`)  
**Data:** 15/12/2026  
**Escopo:** Mapeamento técnico baseado no schema SQL (`supabase/migrations/*`), rotas (`app/api/**`), módulo servidor (`src/server/**`), configurações (`next.config.ts`) e Bot WhatsApp (`bot/**`).

---

## 1. Dados pessoais armazenados no banco e Storage (Supabase)

| Origem / Tabela | Campos com dados pessoais / identificáveis | Categoria LGPD | Finalidade principal | Retenção e descarte atuais no código |
|---|---|---|---|---|
| `usuarios` | `id`, `nome`, `telefone` (WhatsApp), `email` (opcional), `google_id` (`0031_usuarios_google_oauth.sql`), `senha_hash` (bcrypt), `status`, `is_superadmin`, `aceitou_termo_em`, `criado_em` | Dados cadastrais comuns (sem dado sensível Art. 5º II) | Autenticação, identificação no app e registro de aceite de termo | Mantido enquanto conta ativa. Em `/api/me/excluir-conta` e `/api/superadmin/usuarios/[id]/anonimizar`: `nome` → `"Usuário removido"`, `telefone` → `anon_<id>`, `email` → `null`, `status` → `"bloqueado"`. **Gap:** `google_id` não é zerado hoje. |
| `membros` | `usuario_id`, `grupo_id`, `apelido`, `posicao`, `estrelas`, `papel_adm`, `papel_fiscal`, `status`, `mostrar_no_ranking` | Dados de perfil esportivo vinculáveis ao usuário | Organização dos grupos, lista semanal, sorteio e ranking | Na exclusão/anonimização: `apelido` → `"Removido"`, `status` → `"inativo"`, papéis → `false`. **Gap:** `anonimizar/route.ts` não força `mostrar_no_ranking = false`. |
| `sessoes` | `usuario_id`, `token_hash` (SHA-256), `expira_em` | Credencial técnica de sessão | Manter login por até 30 dias | Deletado no logout, troca/reset de senha, exclusão de conta e anonimização. |
| `login_tentativas` | `telefone`, `sucesso`, `criado_em` | Dado cadastral / segurança | Rate-limit contra força bruta no login | Expurgado automaticamente após **7 dias** (`src/server/tick.ts`). **Gap:** não apagado imediatamente na autoexclusão. |
| `inscricoes` | `membro_id`, `convidado_nome` (`0013_convidados.sql`), `convidado_por_membro_id`, `forma_pagamento`, `status_pagamento` | Dados de participação; `convidado_nome` é dado de **terceiro** informado por membro | Gestão da lista de titulares/suplentes e cobrança | Jogos e inscrições vinculados com mais de **90 dias** são excluídos em `executarManutencaoGrupo` (`src/server/tick.ts`). |
| `pagamentos` e `pagamentos_pix_lotes` | `valor`, `codigo_transacao` (E2EID Pix), `data_hora_pix`, `comprovante_path`, `pagador_comprovante` (`0021_pagamentos_alerta_adm.sql`), `alerta_adm`, `enviado_por` | Dados financeiros / nome completo de terceiro ou do pagador extraído do comprovante | Conferência financeira da rodada e prevenção de duplicidade | Arquivo do comprovante é limpo quarta-feira 23:59; registro de pagamento segue retenção do jogo (90 dias). **Gap:** `pagador_comprovante` e `alerta_adm` podem manter nome do pagador mesmo após exclusão da conta até os 90 dias. |
| Storage bucket privado `comprovantes` | Imagens JPG/PNG e PDFs de comprovantes Pix (frequentemente contêm **nome completo, CPF parcial/total, agência/conta, banco, valor**); prints de bugs em `feedbacks/<usuario_id>/...` | Dados financeiros e documentos pessoais em anexo | Validação automática/manual de Pix e suporte técnico | Comprovantes Pix apagados toda **quarta-feira às 23:59** (`src/server/storage.ts`). Prints de `feedbacks` apagados **90 dias após `status = 'resolvido'`** (`src/server/tick.ts`). **Gap:** feedbacks não resolvidos e exclusão antecipada em autoexclusão. |
| `push_subscriptions` | `usuario_id`, `endpoint`, `p256dh`, `auth` | Identificador técnico de dispositivo/navegador | Envio de notificações Web Push | Removido imediatamente em `/api/me/excluir-conta` e `/api/superadmin/.../anonimizar`. |
| `feedbacks` | `usuario_id`, `grupo_id`, `tipo`, `mensagem`, `resumo`, `rota`, `rotas_recentes`, `user_agent`, `viewport`, `pwa`, `print_path` | Relato livre do usuário + telemetria técnica de tela/dispositivo | Suporte, diagnóstico de erros e melhorias | Apagados (com print) **90 dias após `status = 'resolvido'`** (`src/server/tick.ts`). **Gap:** sem prazo máximo para `novo`/`em_analise` e sem limpeza específica na autoexclusão. |
| `erros_sistema` | `ultimo_usuario_id`, `ultimo_grupo_id`, `mensagem`, `detalhe_tecnico`, `user_agent`, `viewport`, `rotas_recentes`, `pwa` | Telemetria de erro; em `pagamento_pix` (`src/server/radar-erros.ts`), `detalhe_tecnico` grava `Jogador: <nome/apelido>` | Observabilidade e diagnóstico de falhas Pix/500 | Apagados **90 dias após `status` in (`resolvido`, `ignorado`)** (`src/server/tick.ts`). |
| `logs` | `grupo_id`, `usuario_id`, `acao`, `entidade`, `antes`, `depois` (`jsonb`), `criado_em` | Auditoria; `antes`/`depois` pode armazenar nome, apelido e telefone em edições de membro/usuário | Trilha de auditoria administrativa e segurança | Logs de grupo expurgados por `retencao_logs_dias` (padrão **30 dias**, opções 15/30/60/90). **Gap:** logs globais (`grupo_id IS NULL`) não têm rotina automática de limpeza. |
| `estatisticas_rodada` | `grupo_id`, `jogo_id`, `membro_id`, gols, assistências, vitórias, empates, derrotas, posição | Estatísticas esportivas agregadas | Ranking histórico do grupo | Mantidas sem nome após anonimização de `usuarios` e `membros` (conforme informado em `/termos`). |
| `whatsapp_bot_sessoes` | `instancia`, `chave`, `dados` (`jsonb`) | Credenciais criptográficas de sessão do WhatsApp Web (Baileys) | Conexão do bot do grupo ao WhatsApp | Mantida enquanto a instância do bot estiver conectada. |
| Memória RAM do servidor (`ip-rate-limit.ts`) | Endereço IP (`x-forwarded-for`, `x-real-ip`) | Dado pessoal indireto (identificador de rede) | Rate-limit contra brute-force e log `console.warn` em atividade suspeita | Efêmero em RAM (janela deslizante, limpeza automática > 1000 chaves); logs de runtime dependem da retenção da plataforma (Vercel). |

---

## 2. Cookies, armazenamento local e permissões do navegador

| Mecanismo | Nome / Escopo | Tipo / Finalidade | Observações LGPD |
|---|---|---|---|
| Cookie `futebol_sessao` | Token aleatório de sessão (`httpOnly`, `sameSite: lax`, `secure` em prod, 30 dias) | **Estritamente necessário** para autenticação | Dispensa banner de consentimento publicitário por ser essencial ao serviço solicitado. |
| Cookie `futebol_modo` | `"jogador"` (`httpOnly`, `sameSite: lax`, `secure` em prod) | **Estritamente necessário** para alternância de visão do Superadmin | Sem rastreamento de terceiros. |
| Cookies `futebol_google_state` e `futebol_google_pendente` | Payloads temporários assinados com HMAC-SHA256 | **Estritamente necessários** para segurança CSRF e conclusão do vínculo OAuth Google | Curta duração apenas durante o fluxo de login/cadastro Google. |
| `localStorage` / `sessionStorage` | Grupo selecionado no topo e adiamento de pendências no UI | Preferência local de interface no dispositivo | Não envia dados publicitários. |
| Analytics / Marketing de terceiros | **Nenhum encontrado** (sem GA4, Meta Pixel, Hotjar, Clarity etc.) | N/A | Excelente prática de minimização. |
| Permissão de Microfone | `Permissions-Policy: microphone=(self)` (`next.config.ts`) | **Gol por voz** (Plano Pro) via Web Speech API do navegador | Reconhecimento ocorre na API do navegador; o backend não grava nem armazena áudio bruto. Convém explicitar isso em `/termos`. |

---

## 3. Terceiros, operadores e transferências internacionais

> **Base normativa:** Arts. 33 a 36 e 39 da LGPD + **Res. CD/ANPD nº 19/2024** (Cláusulas-Padrão Contratuais — SCCs) e **Res. CD/ANPD nº 32/2026** (Decisão de Adequação para UE/EEE).

| Terceiro / Serviço | Papel LGPD provável | Dados transmitidos | Onde aparece no código | Localização provável e requisito Art. 33 / Art. 39 |
|---|---|---|---|---|
| **Supabase** (Postgres + Storage) | **Operador** | Toda a base de dados e arquivos privados de comprovantes/prints | `src/server/db.ts`, `src/server/storage.ts`, `bot/src/auth-supabase.mjs` | Região confirmada: **`us-west-2` (EUA — Oregon)**. Requer DPA (Art. 39) + Cláusulas-Padrão Contratuais (Res. CD/ANPD nº 19/2024, Art. 33). |
| **Vercel** (Hospedagem Next.js) | **Operador** | Requisições HTTP, IPs nos logs de plataforma, cookies, payloads de API | Hospedagem do app (`APP_URL`) | EUA / edge global. Confirmar DPA Vercel e mecanismos Art. 33 (SCCs). |
| **Provedor do Bot WhatsApp** (ex.: Render via `WHATSAPP_BOT_URL`) | **Operador** | Sessão Baileys, mensagens de aviso, listagem de apelidos/status de pagamento nos comandos `!lista`/`!times` | `src/server/whatsapp-bot.ts`, `bot/src/*` | Verificar região e DPA do provedor de hospedagem do bot. |
| **Google LLC — OAuth** | Controlador independente / provedor de identidade | `google_id` (`sub`), `email`, `nome` | `src/server/auth/google-oauth.ts` | EUA. Uso voluntário pelo usuário ao clicar em entrar/vincular com Google. |
| **Google LLC — Gemini API** | **Operador** | **(1)** Imagem/PDF do **comprovante Pix completo** (`validar-comprovante-ia.ts`, inclusive CPF/nome/conta contidos no arquivo); **(2)** Texto de feedback/erro > 90 chars (`resumo-ia.ts`) | `src/server/validar-comprovante-ia.ts`, `src/server/resumo-ia.ts` | **Validado (15/12/2026):** projeto `Futebol-App` em **Paid Tier (Nível 1)** (termos pagos sem uso de inputs para treino). Manter DPA/SCCs arquivados. |
| **Groq Inc.** (`api.groq.com`) e **OpenRouter** (`openrouter.ai`) | **Operador** (fallback Vision) | Imagem JPG/PNG do **comprovante Pix** quando Gemini falha (`validar-comprovante-ia.ts`) | `src/server/validar-comprovante-ia.ts` | EUA. **Groq validado (15/12/2026)** em *Data Controls* (sem retenção/treinamento); caso `OPENROUTER_API_KEY` venha a ser ativada no futuro, confirmar ZDR antes. |
| **WhatsApp / Meta** | Rede de mensageria / controlador independente no ecossistema do usuário | Mensagens enviadas no grupo do WhatsApp configurado pelo ADM (`!lista`, `!times`, lembretes) | `bot/src/*` | EUA/Global. Transparência obrigatória em `/termos` explicando que avisos do grupo são enviados via WhatsApp conforme configuração do ADM. |
| **Serviços Web Push dos navegadores** (Google FCM / Apple APNs / Mozilla) | Infraestrutura de entrega | Payload de notificação push e endpoint do navegador (criptografado via VAPID) | `src/server/notificacoes.ts`, `push_subscriptions` | Global. Evitar colocar dados sensíveis ou pessoais desnecessários no texto da notificação push. |
| **OpenStreetMap Nominatim / Esri ArcGIS / MET Norway / Open-Meteo / wttr.in** | Provedores auxiliares (sem PII de jogador) | Nome/endereço e coordenadas do **campo de futebol** (dado do grupo, não do titular) | `app/api/geo/route.ts`, `next.config.ts`, `bot/src/comandos.mjs` | Sem envio de dados pessoais de jogadores. |

---

## 4. Controles de segurança técnica já implementados (Art. 46 LGPD)

Pontos positivos comprovados no repositório atual:
1. **Isolamento de acesso ao banco (`0027_seguranca_rls_e_rpc.sql` e demais migrations):** RLS ativada em todas as tabelas sensíveis sem políticas públicas permissivas; acesso centralizado no backend Next.js via `SUPABASE_SERVICE_ROLE_KEY` protegida por `import "server-only"` (`src/server/env.ts`, `src/server/db.ts`).
2. **Storage privado e URLs temporárias (`src/server/storage.ts`):** bucket `comprovantes` configurado como `public = false`, limite de 2 MB, MIME restrito (`jpeg`, `png`, `pdf`) e visualização exclusivamente por URL assinada de **30 minutos**.
3. **Autenticação e proteção de credenciais (`src/server/auth/`):** senhas com `bcryptjs`, tokens de sessão aleatórios armazenados apenas como hash **SHA-256**, cookies `httpOnly` + `sameSite: lax` + `secure` em produção, expiração de 24h para senha temporária e rate-limit por telefone e IP.
4. **Cabeçalhos HTTP e CSP (`next.config.ts`):** HSTS com `preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restringindo câmera/geolocalização e limitando microfone a `self`, além de `Content-Security-Policy` restritiva e `poweredByHeader: false`.
5. **Expurgo programado (`src/server/tick.ts`, `src/server/storage.ts`):** limpeza automática de comprovantes Pix na quarta-feira 23:59, `login_tentativas` > 7 dias, `logs` por grupo conforme `retencao_logs_dias` (padrão 30 dias), jogos/feedbacks resolvidos/erros resolvidos > 90 dias.
