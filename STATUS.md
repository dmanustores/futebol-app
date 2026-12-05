# Status do Projeto — Peneira FC (Lista de Futebol)

**Última atualização:** 05/12/2026  
**Último commit de referência:** `8ed9979` (`main`)  
**Stack:** Next.js 16.4.6 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Zod 4, Supabase, Web Push e Bot WhatsApp (Baileys / Node 22).

---

## Validação Técnica Atual

- **Typecheck (`npx tsc --noEmit`):** aprovado (0 erros)
- **Testes unitários (`npm test`):** 49/49 testes aprovados em 11 suítes (`tests/unit/*.test.ts`)
- **Lint (`npm run lint`):** aprovado (0 erros)
- **Build de produção (`npm run build`):** aprovado (50/50 páginas geradas)
- **Sintaxe do Bot (`node --check bot/src/comandos.mjs`):** aprovado

---

## Funcionalidades Implementadas

### 1. Autenticação, Contas e Perfil `[CONCLUÍDO]`
- Login, logout, cadastro por código de convite (`/login`, `/cadastro/[codigoConvite]`) e troca de senha obrigatória/voluntária (`/trocar-senha`).
- Aceite de Termos de Uso (`/termos`, `/api/me/aceitar-termo`).
- Perfil do jogador (`/perfil`) com edição de apelido, posição preferida, tema claro/escuro (`/api/me/modo`) e visualização de status do termo.
- Controle de papéis por grupo (`adm`, `fiscal`, `membro`) e `superadmin` global.

### 2. Início, Mural, Temporada e Ranking `[CONCLUÍDO]`
- Painel inicial (`/inicio`) em formato hub com resumo do próximo jogo, localização com links de mapa (`MapaLinksIcones`), dados de Pix, Carta do Jogador (estatísticas da temporada) e Mural de Avisos.
- Ranking de artilharia, assistências e aproveitamento da temporada (`/ranking`, `/api/grupos/[grupoId]/ranking`).
- Histórico de rodadas e partidas anteriores (`/historico`, `/api/grupos/[grupoId]/historico`).
- Notificações Web Push (`/api/push/inscrever`) e comunicados pendentes de novidade (`/api/me/comunicado-pendente`).

### 3. Lista Semanal, Inscrições e Convidados `[CONCLUÍDO]`
- Lista do jogo da semana (`/lista`) com separação de titulares, suplentes, goleiros, convidados e badges de pagamento.
- Minha inscrição (`/minha-inscricao`) com confirmação/cancelamento dentro do prazo, escolha de forma de pagamento (Pix ou no local) e envio de comprovante.
- Cronograma semanal automático (`src/domain/cronograma.ts` + `/api/tick`): abertura na sexta-feira às 11h, tolerância de 2h após o horário do jogo e limpeza automática na quarta-feira às 23:59 (`America/Sao_Paulo`).
- Promoção automática de suplentes (`src/server/promocao.ts`): janela até 16h e ciclos de 10 minutos após as 16h, priorizando membros sem advertência antes de advertidos e convidados.
- Suporte a convidados (`/api/jogos/[jogoId]/convidados`) com limite configurável por membro e definição de estrelas para sorteio.

### 4. Pagamentos Pix, Comprovantes e Caixa Mensal `[CONCLUÍDO]`
- Geração/validação de chave Pix e código Pix único por pagamento (`0012_pagamentos_codigo_pix_unico.sql`, `0016_pagamentos_unico_por_inscricao.sql`).
- Upload e análise de comprovantes Pix com validação local e por IA (`validar-comprovante-local.ts`, `validar-comprovante-ia.ts`).
- Gestão financeira da rodada (`/gestao/financeiro`, `/api/jogos/[jogoId]/financeiro`): conferência de comprovantes Pix, pagamentos no local, contestação e estorno.
- Caixa mensal do grupo (`/api/grupos/[grupoId]/caixa` + movimentações, fechamento e reabertura com idempotência em `0017_caixa_idempotencia.sql`).

### 5. Sorteio de Times e Coletes `[CONCLUÍDO]`
- Sorteio automático e manual (`/gestao/sorteio`, `/times`) com validação das regras duras (R1–R4), penalidades (E1–E5) e índice de repetição.
- Fluxo completo de rascunho, alocação manual, definição de goleiros, validação e confirmação (`/api/sorteios/[sorteioId]/*`).
- Configuração de tamanho do time (ex.: 1 goleiro + N na linha) e personalização de cores de coletes e nomes dos times (`/api/grupos/[grupoId]/coletes`, `/api/jogos/[jogoId]/times-cores`).

### 6. Partidas ao Vivo e Comando de Voz `[CONCLUÍDO]`
- Controle de partidas ao vivo (`/partidas`, `/api/jogos/[jogoId]/partidas`, `/api/partidas/[partidaId]/*`) com cronômetro, placar ao vivo, regra de empate e encerramento do dia.
- Bloqueio de início de partida quando não há sorteio confirmado.
- Registro atômico de eventos (`0015_eventos_partida_atomico.sql`): gols, assistências e gol contra.
- **Gol por voz:** reconhecimento de voz em pt-BR para registrar gol/assistência/cor de colete, restrito ao plano **Pro** (`podeUsarVoz`).

### 7. Gestão do Grupo, Presença e Logs `[CONCLUÍDO]`
- Hub de gestão (`/gestao`) com abas e cards de resumo para:
  - Aprovações pendentes (`/gestao/pendentes`)
  - Membros, estrelas, advertências, papéis e reset de senha (`/gestao/membros`)
  - Presença pós-jogo (`/gestao/presenca`) com advertência automática para faltosos com pagamento no local
  - Configurações do grupo em abas (`/gestao/configuracoes`): dados do grupo, regras de lista/cronograma, convidados, coletes e Bot WhatsApp
  - Logs de auditoria (`/gestao/logs`)
- Busca de geolocalização (`/api/geo`) para endereço/mapa do campo.

### 8. Planos (Free / Basic / Pro), Bot WhatsApp e Lembretes `[CONCLUÍDO]`
- Consolidação dos planos em **Free**, **Basic** e **Pro** (com fallback `ultra -> pro` para compatibilidade):
  - **Free:** app completo sem bot WhatsApp e tom padrão.
  - **Basic:** libera Bot WhatsApp com mensagens padrão.
  - **Pro:** libera tom boleiro com sorteio sem repetição, edição de até 5 variações de frases para eventos automáticos e rodapés de comandos (`WhatsappFrasesBotCard`), e **Gol por voz**.
- Bot WhatsApp Baileys multi-instância (`bot/`): cada grupo conecta seu próprio número com sessão persistida no Supabase (`0011_whatsapp_bot_sessoes.sql`).
- Comandos interativos no grupo (`bot/src/comandos.mjs`): `!lista`, `!times`, `!pix`, `!local` / `!horario` e `!ajuda`, com proteção anti-spam (60s/comando, 10s/grupo, máx. 6 respostas em 5 min).
- Lembrete automático de vagas abertas (`src/domain/lembrete-vagas.ts`) integrado ao `/api/tick`.

### 9. Painel Superadmin `[CONCLUÍDO]`
- Visão geral (`/superadmin`), gerenciamento de grupos e alteração de planos (`/superadmin/grupos`), usuários com reset de senha e anonimização (`/superadmin/usuarios`) e comunicados de novidades (`/superadmin/novidades`).

### 10. PWA, Interface e Navegação `[CONCLUÍDO]`
- Manifesto PWA (`app/manifest.ts`) com ícones maskable para Android e ajustes de barra de status para iOS.
- Modo escuro com contraste refinado e suporte a `<select>` nativos (`color-scheme: dark` em `app/globals.css`).
- Barra inferior mobile (`AppNav`) com destaque da aba ativa, botão elevado centralizado para Partidas e navegação auxiliar `VoltarMais` nas telas acessadas pelo menu Mais.

---

## Correções Recentes Consolidadas `[CONCLUÍDO]`

- **Bot WhatsApp (`!lista` e `!times`):** correção do relacionamento de membros e inclusão de convidados nas listagens (`6f41754`), além de proteção anti-spam reforçada (`c73f8e2`) e Dockerfile atualizado para Node 22 + Git (`bfcfc67`, `fb4643a`).
- **Partidas:** bloqueio de início de partida sem sorteio confirmado (`02d0776`) e registro atômico de eventos no banco (`0015`).
- **Cronograma e Limpeza:** ajuste da abertura para 11h, tolerância de 2h após o jogo e limpeza na quarta-feira às 23:59 (`3f47047`).
- **PWA e Mobile:** adição de ícones maskable com zona segura no Android (`f1b0caf`) e remoção do blur fosco no topo do iOS (`c736bb`).
- **UI e Dark Mode:** exibição da data do jogo no financeiro (`1da2490`), padronização do Superadmin (`a8fd864`), correção de `<select>` no modo escuro e melhorias de navegação (`8ed9979`).

---

## Estrutura de Banco e Testes

- **Migrations (`supabase/migrations/`):** 20 arquivos (`0001_base.sql` até `0017_caixa_idempotencia.sql`).
- **Testes unitários (`tests/unit/`):** 11 suítes cobrindo caixa, lembrete de vagas, catálogo de mensagens/planos, pagamento, partidas, Pix, presença, promoção, semana completa, sorteio e temporada.
