# Status do Projeto — Peneira FC (Lista de Futebol)

**Última atualização:** 07/12/2026  
**Último commit de referência:** `8ed9979` (`main`)  
**Stack:** Next.js 16.4.6 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Zod 4, Supabase, Web Push e Bot WhatsApp (Baileys / Node 22).

---

## Validação Técnica Atual

- **Typecheck (`npx tsc --noEmit`):** aprovado (0 erros)
- **Testes unitários (`npm test`):** 84/84 testes aprovados em 18 suítes (`tests/unit/*.test.ts`)
- **Lint (`npx eslint app src tests`):** aprovado (0 erros)
- **Build de produção (`npm run build`):** aprovado (57/57 páginas geradas)
- **Sintaxe do Bot (`node --check bot/src/comandos.mjs`):** aprovado

---

## Funcionalidades Implementadas

### 1. Autenticação, Contas e Perfil `[CONCLUÍDO]`
- Login, logout, cadastro por código de convite (`/login`, `/cadastro/[codigoConvite]`) e troca de senha obrigatória/voluntária (`/trocar-senha`).
- Aceite de Termos de Uso (`/termos`, `/api/me/aceitar-termo`).
- Perfil do jogador (`/perfil`) com edição de apelido, posição preferida, número da camisa (`1..99`), visibilidade no ranking (`mostrar_no_ranking`, `/api/me/perfil-ranking`), tema claro/escuro (`/api/me/modo`), "Meu histórico" (presença e pagamento), visualização de status do termo e autoexclusão LGPD (`/api/me/excluir-conta`).
- Controle de papéis por grupo (`adm`, `fiscal`, `membro`) e `superadmin` global.

### 2. Início, Mural, Temporada e Ranking `[CONCLUÍDO]`
- Painel inicial (`/inicio`) em formato hub com resumo do próximo jogo, localização com links de mapa (`MapaLinksIcones`), dados de Pix, Carta do Jogador (estatísticas, posições no grupo, forma recente e compartilhamento em texto/imagem `next/og`) e Mural de Avisos.
- Ranking v2 de jogadores (`/ranking`, `/api/grupos/[grupoId]/ranking`, `/api/grupos/[grupoId]/ranking/imagem`) com 7 abas individuais (*Artilharia, Assistências, G + A, Vitórias, Aproveit., Presença, Goleiros*), 5 períodos (*Temporada, 6 meses, Mês, Última rodada, Total*), base permanente `estatisticas_rodada`, modal público do colega e compartilhamento em texto/imagem.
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
- **Lista, Suplentes e Convite:** correção do toast `Suplente #undefined` ao entrar na lista (`ListaJogoClient.tsx`), reabertura automática da lista quando há vaga (`promocao.ts`, `minha/route.ts`, `[inscricaoId]/route.ts`), regra de promoção de suplentes antes das 16h condicionada ao aval de ADM/Fiscal no grupo (`promover_suplente_antes_prazo` em `grupos.ts`, `inscricao.ts`, `ConfiguracoesGrupoClient.tsx`, `ListaJogoClient.tsx`), botão de copiar link de convite no cabeçalho da lista (`jogo-atual/route.ts`, `ListaJogoClient.tsx`), aprovação manual de Pix pendente pelo ADM direto na lista (`/api/inscricoes/[inscricaoId]/aprovar-pix`, `ListaJogoClient.tsx`) e layout responsivo das linhas da lista no mobile para evitar corte/sobreposição de botões de gestão (`ListaJogoClient.tsx`).
- **Cancelamento por imprevistos, Garantia de crédito e Otimização Pix:** migration `0018_creditos_cancelamento.sql` (`creditos_membros`, `jogos.status = 'cancelado'`, `inscricoes.credito_utilizado_id`), API de cancelamento pelo ADM (`/api/jogos/[jogoId]/cancelar`), reabertura segura pelo Superadmin (`/api/jogos/[jogoId]/reabrir`), configuração `credito_cancelamento_ativo` no grupo (`grupos.ts`, `ConfiguracoesGrupoClient.tsx`), abatimento automático na próxima inscrição e devolução em cancelamento (`/api/jogos/[jogoId]/inscricoes/*`), exibição no Perfil (`app/(app)/perfil/page.tsx`), controle no Financeiro (`/api/grupos/[grupoId]/creditos`, `FinanceiroGestaoClient.tsx`), aviso **Garantia de crédito** voltado ao jogador comum no rodapé da lista (`jogo-atual/route.ts`, `ListaJogoClient.tsx`) e paralelização + atualização instantânea na aprovação manual de Pix (`/api/inscricoes/[inscricaoId]/aprovar-pix`, `ListaJogoClient.tsx`).
- **Sorteio às 16:30, Aprovação ADM/Fiscal, Sugestão Manual, Logs de Times e Equilíbrio Compensado:**
  - `src/domain/cronograma.ts`, `src/schemas/grupos.ts`, `app/api/grupos/[grupoId]/config/route.ts`, `app/api/grupos/route.ts`, `src/components/GrupoDadosFields.tsx`, `src/components/ConfiguracoesGrupoClient.tsx`, `app/api/jogos/[jogoId]/sorteios/automatico/route.ts`, `app/api/jogos/[jogoId]/sorteio-atual/route.ts` e `src/server/tick.ts`: configuração de `hora_sorteio` pelo ADM (padrão `16:30`) em Configurações → Lista e Vagas, bloqueio do sorteio automático antes desse horário e geração automática no horário em `rascunho` aguardando aprovação de ADM/Fiscal com notificação push (`src/server/notificacoes.ts`).
  - `src/components/SorteioGestaoClient.tsx`, `src/schemas/sorteio.ts` e `app/api/jogos/[jogoId]/sorteios/rascunho/route.ts`: botões **Aprovar sorteio** e **Gerar novo sorteio** no estado de aprovação, sugestão automática de **Montagem manual** (copiando os times atuais via `copiarDeSorteioId`) quando há nova tentativa após já ter regerado ou em falha do automático.
  - `src/server/sorteio.ts`, `app/api/sorteios/[sorteioId]/confirmar/route.ts`, `alocacao/route.ts`, `goleiros/route.ts` e `src/components/LogsGestaoClient.tsx`: registro completo do snapshot dos times (`A`, `B`, `C`, jogadores, papel, estrelas e soma) nos logs de controle e exibição formatada em `/gestao/logs`.
  - `src/domain/sorteio/penalidades.ts`, `src/domain/sorteio/gerar.ts` e `tests/unit/sorteio.test.ts`: reforço da regra R4 (nunca 2 jogadores 5★ quando `<= 3`) e algoritmo com draft compensado + busca local para parear `5★/4★` com `1★/2★` em vez de empilhar `[5,4,3,2]`, minimizando a diferença de soma de estrelas.
- **Cota de 2 + 2 Sorteios Automáticos, Ajustes 16:00–16:30 e Badge "Não Pagou":**
  - `supabase/migrations/0023_sorteio_extras_e_fila.sql`, `src/domain/sorteio/tipos.ts`, `src/server/sorteio.ts`, `app/api/jogos/[jogoId]/sorteio-atual/route.ts`, `app/api/jogos/[jogoId]/sorteios/liberar-extras/route.ts` e `src/components/SorteioGestaoClient.tsx`: limite de **2 sorteios automáticos** por jogo (`LIMITE_SORTEIOS_AUTO_PADRAO = 2`) com opção explícita do ADM/Fiscal para liberar **+2 sorteios automáticos** (`sorteios_auto_extras_liberados`, até `LIMITE_SORTEIOS_AUTO_MAXIMO = 4`), bloqueio definitivo após 4 tentativas exigindo **montagem manual** e botões dedicados em `/gestao/sorteio`.
  - `src/domain/cronograma.ts`, `app/api/jogos/[jogoId]/inscricoes/route.ts`, `supabase/migrations/0023_sorteio_extras_e_fila.sql` e `tests/unit/semana-completa.test.ts`: janela padrão de promoção de suplentes até o horário do sorteio (`16:30` por padrão quando `hora_limite_promocao` não está configurada), prevenção de fura-fila na RPC `inscrever` (`p_apos_prazo_pagamento`) para inscrições após o prazo de pagamento e prazo de 10 minutos (`calcularPrazoPagamentoPromocao`) para Pix tardio após `16:00`.
  - `src/components/StatusPagamentoBadge.tsx`, `src/components/ListaJogoClient.tsx` e `src/components/MinhaInscricaoClient.tsx`: exibição explícita de **"Não Pagou"** para suplentes rebaixados por falta de pagamento até `16:00` (mantendo **"Contestado"** distinto).
  - `src/components/Toast.tsx` e `src/components/SorteioGestaoClient.tsx`: aumento da duração dos avisos flutuantes (`duracaoMs`, padrão `9s` para erros e `4s` para sucesso, com botão de fechar), toast de `10s` no sorteio, alerta inline persistente de erros e aviso preventivo de titulares com pagamento pendente/contestado com link direto para `/gestao/financeiro`.
  - `src/domain/sorteio/gerar.ts`, `src/domain/sorteio/validar.ts`, `src/domain/sorteio/tipos.ts`, `src/server/sorteio.ts`, `src/components/SorteioGestaoClient.tsx` e `tests/unit/sorteio.test.ts`: remoção do bloqueio de sorteio automático por quantidade de goleiros (`0, 1, 2` ou `4+`), permitindo sortear os 3 times completos diretamente pelo botão automático (respeitando a cota `2 + 2` até exigir montagem manual no 5º sorteio) e ajustando a regra R1 para aceitar `0` ou `1` goleiro por time quando há menos de `3` goleiros no jogo.
  - `src/components/SorteioGestaoClient.tsx`: ao realizar o sorteio automático (`sortearAutomatico`) ou aprovar (`confirmarSorteio`) em `/gestao/sorteio`, redireciona diretamente para `/times` (com `?grupoId=...`) sem precisar exibir toast; barra de ações simplificada no padrão minimalista de `/times` (exibindo **`Liberar +2 sorteios`** diretamente nos botões, sem card amarelo extenso nem texto longo de goleiros).
  - `src/domain/cronograma.ts`, `src/server/sorteio.ts`, `app/api/jogos/[jogoId]/sorteio-atual/route.ts`, `app/api/jogos/[jogoId]/sorteios/automatico/route.ts`, `src/components/SorteioGestaoClient.tsx` e `tests/unit/sorteio.test.ts`: liberação antecipada opcional para ADM/Fiscal iniciar o sorteio automático antes do horário configurado (`16:30`), logo após o prazo de pagamento (`16:00`), quando a lista titular estiver completa, com todos pagos/no local e sem suplentes elegíveis na fila (`podeIniciarSorteioAutomatico`).
  - `src/components/EscolherSorteioManualModal.tsx`, `src/components/TimesClient.tsx`, `src/components/SorteioGestaoClient.tsx`, `src/schemas/sorteio.ts`, `app/api/sorteios/[sorteioId]/alocacao/route.ts`, `app/api/sorteios/[sorteioId]/finalizar-manual/route.ts`, `app/api/jogos/[jogoId]/sorteio-atual/route.ts`, `supabase/migrations/0025_sorteio_manual_finalizado.sql`, `app/globals.css` e `tests/unit/sorteio.test.ts`: ao entrar na montagem manual (`Ajustar manual` ou `Montagem manual`), pergunta se deseja aproveitar algum sorteio existente (`Sorteio 1`..`4` / `Time Montagem Manual`) ou começar do zero; na edição manual (`modoEdicaoManual`), exibe apenas os 3 times com troca direta 1×1 (`⇄`), rótulo `GOLEIRO` corrigido no modo escuro e botão **`Finalizar Edição Manual`** (acima e abaixo dos times), que marca `manual_finalizado = true`, substitui eventuais rascunhos manuais antigos não confirmados e retorna para `/times`; na tela `/times`, exibe somente os sorteios automáticos (`Sorteio 1`..`4`) e no máximo **um único card `Time Montagem Manual`** somente após finalizar a edição, ocultando os times abaixo enquanto nenhum card estiver selecionado.
- **Isolamento total e troca instantânea entre Superadmin × Jogador:**
  - `src/server/auth/sessao.ts`, `src/server/guards.ts`, `src/server/pendentes.ts`, `app/(app)/layout.tsx`, `app/(app)/gestao/layout.tsx`, `app/(app)/inicio/page.tsx`, `app/api/grupos/route.ts`, `app/api/auth/me/route.ts` e `app/api/inscricoes/[inscricaoId]/forma-pagamento/route.ts`: criado `ehModoJogadorSimulado()` para que, quando uma conta Superadmin alterna para o modo **Jogador**, não herde absolutamente nenhum privilégio de Superadmin, ADM ou Fiscal (mesmo que possua `papel_adm`/`papel_fiscal` na tabela `membros`), bloqueando rotas `/gestao` e `/superadmin` e retornando apenas permissões de jogador comum.
  - `src/components/GrupoSeletorTopo.tsx` e `src/components/AppNav.tsx`: ao alternar o **Modo de acesso**, limpa imediatamente o grupo salvo (`localStorage`), pendências adiadas (`sessionStorage`) e parâmetros `?grupoId=` antigos, realizando navegação completa (`window.location.assign`) para remontar instantaneamente layout, permissões e estado de todos os componentes sem vazamento entre modos.
- **Superadmin em demonstrações/implantação e atalho na tela Times:**
  - `app/api/jogos/[jogoId]/sorteios/automatico/route.ts` e `app/api/jogos/[jogoId]/sorteio-atual/route.ts`: liberação do sorteio automático antes do horário configurado exclusivamente para Superadmin (mantendo a trava de horário para ADM e Fiscal).
  - `src/components/TimesClient.tsx`: exibição do atalho **Ir para Gestão → Sorteio** (e aviso de rascunho/desatualizado com ação direta) para Superadmin, ADM e Fiscal quando o sorteio ainda não estiver confirmado.
- **Autonomia operacional do ADM e Superadmin (edição cadastral e destravamento do jogo):**
  - `src/schemas/membros.ts`, `app/api/membros/[membroId]/dados/route.ts`, `app/api/membros/[membroId]/inativar/route.ts` e `src/components/MembrosGestaoClient.tsx`: edição completa de dados do membro pelo ADM/Superadmin (**nome de cadastro**, **apelido**, **telefone/WhatsApp** com validação de unicidade e **posição** sincronizada automaticamente com eventual inscrição ativa em jogo não encerrado), além de **inativação de membro no grupo** com confirmação e proteção do último ADM ativo.
  - `app/api/superadmin/usuarios/[usuarioId]/dados/route.ts` e `app/superadmin/usuarios/page.tsx`: edição de **nome de cadastro** e **telefone (WhatsApp)** de qualquer conta ativa pelo Superadmin.
  - `src/schemas/jogos.ts`, `app/api/jogos/[jogoId]/inscricoes/route.ts`, `app/api/inscricoes/[inscricaoId]/forma-pagamento/route.ts` e `src/components/ListaJogoClient.tsx`: permissão para ADM/Superadmin **inscrever manualmente um membro ativo** na lista (com abatimento automático de crédito), **alternar a forma de pagamento (`Pix` ↔ `No local`)** de inscrições não pagas mesmo após o prazo e **aprovar manualmente (dar baixa) no próprio pagamento pendente/contestado** direto na lista, igual aos demais jogadores.
- **Pix conjunto (1 comprovante para múltiplas vagas titulares):**
  - `supabase/migrations/0024_pix_conjunto.sql` (**aplicada no Supabase**): criada tabela `pagamentos_pix_lotes` (com unicidade do código E2EID ativo por lote) e colunas `pix_conjunto_lote_id` e `pix_conjunto_ressalva` em `pagamentos`.
  - `src/schemas/pagamentos.ts`, `src/server/validar-comprovante-ia.ts`, `app/api/inscricoes/[inscricaoId]/comprovante/analisar/route.ts` e `app/api/inscricoes/[inscricaoId]/comprovante/route.ts`: suporte a `inscricoes_adicionais_ids` e `quantidade_vagas` validando o valor somado (`N × valor do jogo`) apenas para titulares/convidados com Pix pendente (bloqueando suplentes), dando baixa automática em todas as vagas selecionadas e registrando `pix_conjunto_ressalva = true`.
  - `app/api/pagamentos/[pagamentoId]/contestar/route.ts` e `estornar/route.ts`: desativação automática do lote quando todos os pagamentos vinculados são contestados/estornados.
  - `src/components/MinhaInscricaoClient.tsx`, `app/api/jogos/[jogoId]/financeiro/route.ts` e `src/components/FinanceiroGestaoClient.tsx`: checkbox *"Este Pix também paga outra(s) vaga(s) da lista"* com destaque para os convidados do jogador, lista de titulares pendentes, cálculo automático do total esperado e exibição da etiqueta **"Pix conjunto — conferência ADM"** no Financeiro.
  - `src/components/ListaJogoClient.tsx`: substituído o link textual *"Ver comprovante"* no card de status `Pago ✓ · Presença confirmada` por ícone compacto de comprovante alinhado ao lado oposto na mesma linha, e adicionado ícone de atalho para `/gestao/sorteio` no canto direito do cabeçalho de **Titulares** (para ADM/Fiscal/Superadmin).

---

## Alterações de Interface Validadas Localmente (Aguardando Commit / Push) `[CONCLUÍDO]`

- **Cards padronizados e remoção de duplicação de Coletes:**
  - `src/components/ConfiguracoesGrupoClient.tsx`: submenus `Geral e Regras` e `Bot WhatsApp` convertidos para o padrão de cards do Painel de Gestão com botão `< Voltar para Configurações`; removida a aba duplicada `Cores de Coletes` (mantida exclusivamente dentro de Sorteio).
  - `src/components/GestaoTabs.tsx`: subtítulo de `Configurações do Grupo` ajustado para `"Dados, regras e bot"`.
  - `src/components/FinanceiroGestaoClient.tsx`: seções `Caixa do Mês` e `Pagamentos do Jogo` convertidas para cards no mesmo padrão com botão `< Voltar para Financeiro`.
  - `app/(app)/gestao/page.tsx`, `app/superadmin/page.tsx`, `src/components/ConfiguracoesGrupoClient.tsx` e `src/components/FinanceiroGestaoClient.tsx`: removido `truncate` dos cards para evitar corte de texto (`...`) no celular.
- **Ajustes iPhone / iOS Safari:**
  - `src/components/AppNav.tsx` e `app/globals.css`: estendido o fundo sólido abaixo da barra inferior mobile (`after:top-full after:h-[50vh]`) e definido `background-color: var(--background)` em `html, body` para evitar faixa preta/vazamento de conteúdo da tela abaixo do menu durante rebote de rolagem ou fechamento do teclado virtual no iOS PWA; adicionado `blur()` automático do campo ativo ao abrir o menu **Mais**, ampliado o backdrop (`-bottom-96`) e aumentado o espaçamento inferior do drawer (`pb-9`) para impedir sobreposição do botão elevado de Partidas sobre **Sair da conta**.
  - `src/components/GrupoDadosFields.tsx` e `app/globals.css`: regra global para `input[type="time"]`, `date` e `datetime-local` (`min-width: 0; max-width: 100%; appearance: none;`) e `min-w-0` nas colunas do grid para impedir que `Hora do jogo` ultrapasse o card no iOS.
- **Formas de pagamento aceitas por grupo:**
  - `src/schemas/grupos.ts`, `app/api/grupos/[grupoId]/config/route.ts`, `app/api/grupos/[grupoId]/jogo-atual/route.ts`, `app/api/jogos/[jogoId]/inscricoes/route.ts`, `app/api/inscricoes/[inscricaoId]/forma-pagamento/route.ts`: suporte a `formas_pagamento_aceitas` (`pix`, `dinheiro`, `cartao`), exigindo pelo menos 1 opção ativa e validando inscrições e trocas de forma de pagamento no servidor.
  - `src/components/GrupoDadosFields.tsx`, `src/components/ConfiguracoesGrupoClient.tsx`, `app/superadmin/grupos/page.tsx`: checkboxes para habilitar/desabilitar *Pix*, *Dinheiro no local* e *Cartão de crédito no local*.
  - `src/components/ListaJogoClient.tsx`, `src/components/MinhaInscricaoClient.tsx`: filtro das opções exibidas ao jogador conforme as formas habilitadas pelo grupo.
- **Reestruturação de Configurações do Grupo em 4 cards:**
  - `src/components/GrupoDadosFields.tsx` e `src/components/ConfiguracoesGrupoClient.tsx`: separação de `Geral e Regras` em 3 cards focados (**Dados do Grupo**, **Lista e Convidados** e **Regras da Partida**) junto ao card **Bot WhatsApp**, com botão único de salvar por tela e separação clara das permissões de ADM e Fiscal.
- **Intervalo e janelas configuráveis do lembrete de vagas abertas:**
  - `src/domain/lembrete-vagas.ts`, `src/schemas/grupos.ts`, `app/api/grupos/[grupoId]/config/route.ts`, `src/server/tick.ts`, `src/components/WhatsappBotConfigCard.tsx`, `src/components/ConfiguracoesGrupoClient.tsx` e `tests/unit/lembrete-vagas.test.ts`: adicionado `whatsapp_lembrete_config` por grupo com opções seguras de tempo parado sem nova inscrição (`2h`, `3h` padrão, `4h`, `6h`) e janelas habilitáveis (`Manhã 08h–13h`, `Tarde 13h–19h`, `Início da noite 19h–21h`, sempre antes do horário do jogo) dentro de **Bot WhatsApp → Eventos**.
- **Legenda e comandos do bot alinhados às formas de pagamento do grupo:**
  - `bot/src/comandos.mjs`: leitura de `formas_pagamento_aceitas` para exibir dinamicamente na legenda do `!lista` apenas os status aplicáveis (`✅ Pix pago`, `💵 No local`), ocultar `!pix` do `!ajuda` e responder adequadamente em `!pix` quando o grupo recebe apenas no local.
- **Remoção do termo `"racha"` e banner PWA minimalista:**
  - `app/(app)/inicio/page.tsx`, `src/components/AppNav.tsx` e `src/components/NotificacoesPushCard.tsx`: substituídas todas as ocorrências de `"racha"` por `"jogo"` / `"partida"` (`"Seu jogo organizado"`, `"Seu painel do jogo"`, `"avisos da partida"`, `"notificações da partida"`).
  - `src/components/InstalarAppBanner.tsx`: simplificado o banner superior mantendo o destaque âmbar com texto curto e direto (`"Instale o atalho (...)"` / `"Receba avisos da lista e dos times"`), sem encavalar múltiplas linhas no mobile (o passo a passo completo continua no modal **Como instalar**).
- **Validação pós-edição:** `npx tsc --noEmit` (0 erros), `npx eslint app src` (0 erros) e `npm run build` (54/54 páginas geradas) aprovados.

---

## Estrutura de Banco e Testes

- **Migrations (`supabase/migrations/`):** 28 arquivos (`0001_base.sql` até `0025_sorteio_manual_finalizado.sql`).
- **Base permanente de estatísticas por rodada (Fase 1 — Ranking e Perfil) `[CONCLUÍDO]`** *(migration `0022_estatisticas_rodada.sql` aplicada no Supabase; 0 jogos encerrados pendentes de backfill)*:
  - `supabase/migrations/0022_estatisticas_rodada.sql`: tabela `estatisticas_rodada` (RLS ativo sem políticas, `unique (membro_id, data_jogo)`, sem FK para `jogos` para sobreviver à limpeza de 90 dias) e colunas `mostrar_no_ranking` / `numero_camisa` em `membros`.
  - `src/domain/estatisticas.ts` e `tests/unit/estatisticas.test.ts`: cálculo puro de partidas, vitórias, empates, derrotas, gols, assistências e gols sofridos por goleiro, ignorando convidados.
  - `src/server/estatisticas.ts`, `app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts` e `src/server/tick.ts`: consolidação idempotente (`upsert` + limpeza de obsoletos em caso de reabertura) ao encerrar o dia manualmente e no encerramento automático do jogo no `tick`.
  - `scripts/backfill-estatisticas.mjs`: script único para consolidar os jogos encerrados dos últimos 90 dias.
- **Ranking v2 (Fase 2 — Ranking e Perfil) `[CONCLUÍDO]`:**
  - `src/domain/ranking.ts` e `tests/unit/ranking.test.ts`: 7 abas individuais (*Artilharia, Assistências, G + A, Vitórias, Aproveit., Presença, Goleiros*), 5 períodos (*Temporada, 6 meses, Mês, Última rodada, Total*), mínimo de 30% das rodadas para rankings de taxa, empate real dividindo a posição, variação de posição e texto para WhatsApp.
  - `app/api/grupos/[grupoId]/ranking/route.ts`: leitura da base permanente `estatisticas_rodada` com fallback automático para `jogos` (zero-downtime), filtro `mostrar_no_ranking` e cálculo de posições anteriores.
  - `src/components/RankingClient.tsx`: carrossel horizontal de abas acessível por teclado, seletor de período, fórmula visível ("Como é calculado"), pódio e lista no padrão `DESIGN.md` (sem emojis, sem `truncate`, sem dourado, valores em `font-mono`, modo claro/escuro) e barra fixa com a posição do usuário logado.
- **Perfil v2 e Modal do Colega (Fase 3 — Ranking e Perfil) `[CONCLUÍDO]`:**
  - `src/server/temporada.ts` e `src/domain/temporada.ts`: leitura da base permanente `estatisticas_rodada` com fallback para `jogos`, cálculo de posições no grupo e forma recente (últimas 5 rodadas), além de `obterPerfilColegaGrupo` sem exposição de dados sensíveis.
  - `src/schemas/perfil.ts`, `tests/unit/perfil-schema.test.ts`, `app/api/me/perfil-ranking/route.ts`, `app/api/grupos/[grupoId]/membros/[membroId]/perfil/route.ts` e `app/api/me/excluir-conta/route.ts`: preferências de visibilidade no ranking (`mostrar_no_ranking`), número da camisa (`1..99`), modal público do colega e autoexclusão LGPD pelo próprio jogador.
  - `src/components/ColegaPerfilModal.tsx`, `src/components/PerfilRankingConfigClient.tsx`, `src/components/CartaJogadorCard.tsx`, `src/components/TermoPerfilCard.tsx`, `app/(app)/inicio/page.tsx`, `app/(app)/perfil/page.tsx` e `app/(publico)/termos/page.tsx`: posições no grupo em "Sua temporada" e na Carta, forma recente, card "Complete seu perfil", "Meu histórico" (presença e pagamento), autoexclusão com `ConfirmDialog` e Termo LGPD atualizado.
- **Compartilhamento como imagem (`next/og`) da Carta e do Ranking `[CONCLUÍDO]`:**
  - `app/api/me/carta-imagem/route.tsx` e `app/api/grupos/[grupoId]/ranking/imagem/route.tsx`: geração nativa de PNG (`1080×1350`) via `ImageResponse` (`next/og`) com o visual oficial do Peneira FC para a Carta do Jogador e o Top 5 do Ranking.
  - `src/lib/compartilhar-imagem.ts`, `src/components/CartaJogadorCard.tsx` e `src/components/RankingClient.tsx`: botão **Imagem** usando `navigator.share({ files })` no celular (PWA) com fallback automático para download direto do `.png` no desktop, mantendo o envio em **Texto** para WhatsApp.
- **Feedback dos jogadores (Fases 1, 2, 3 + Print opcional) `[CONCLUÍDO]`** *(migrations `0019_feedbacks.sql` e `0020_feedbacks_print.sql` aplicadas no Supabase)*:
  - Fase 1: `supabase/migrations/0019_feedbacks.sql`, `src/schemas/feedback.ts`, `tests/unit/feedback-schema.test.ts`, `app/api/feedback/route.ts` (limite de 3 envios/hora por usuário, resolução de grupo no servidor e captura de `user-agent`), `src/components/RotaRastreador.tsx` (`app/(app)/layout.tsx`), `FeedbackModal` em `src/components/FeedbackCard.tsx` aberto diretamente pelo menu Mais (`src/components/AppNav.tsx`, removido do Perfil).
  - Fase 2: `app/api/superadmin/feedbacks/route.ts` (`GET` sem telefone), `app/api/superadmin/feedbacks/[feedbackId]/route.ts` (`PATCH` com `registrarLog`), `src/components/FeedbacksSuperadminClient.tsx` (com botão de cópia em ícone compacto), `app/superadmin/feedbacks/page.tsx` e atalhos em `app/(app)/inicio/page.tsx`, `app/superadmin/page.tsx` e `src/components/SuperadminNav.tsx`.
  - Fase 3: limpeza global de relatos `resolvido` (> 90 dias) em `executarTickTodosGrupos` (`src/server/tick.ts`), atualização do Termo LGPD em `app/(publico)/termos/page.tsx` e documentação em `docs/PRD.md`.
  - Print opcional (Fase 4): `supabase/migrations/0020_feedbacks_print.sql` (`print_path`), `app/api/feedback/url-upload/route.ts` (URL assinada no bucket privado `comprovantes/feedbacks/...`), compressão no navegador (`src/lib/comprimir-imagem.ts`) em `FeedbackModal`, visualização por URL assinada em `FeedbacksSuperadminClient.tsx` e remoção automática dos arquivos no Storage ao limpar relatos resolvidos (`src/server/tick.ts`).
- **Testes unitários (`tests/unit/`):** 18 suítes (84 testes aprovados) cobrindo caixa, estatísticas por rodada, feedback, lembrete de vagas, catálogo de mensagens/planos, mural, pagamento, partidas, perfil/ranking schema, Pix, presença, promoção, ranking v2, semana completa, sorteio e temporada.
- **Skills do agente (`.agent/skills/`):** adicionadas as skills `tdd`, `code-review` e `diagnosing-bugs` adaptadas de `mattpocock/skills` (`.agent/skills/tdd/SKILL.md`, `.agent/skills/code-review/SKILL.md` e `.agent/skills/diagnosing-bugs/SKILL.md`), além da skill `qa-seguranca` (`.agent/skills/qa-seguranca/SKILL.md`) e do reforço de trava de segurança em `.agent/rules/validacao-projeto.md` para prevenção de ações destrutivas, QA sistemático em fluxos críticos e atualização obrigatória do `STATUS.md`.
- **Auditoria de layout (`.agent/skills/impeccable/`, `.agent/skills/hallmark/`, `.agents/hooks.json`, `.gitignore`, `eslint.config.mjs`, `PRODUCT.md`, `DESIGN.md`):** instalados o **Impeccable** (motor `v0.1.36`) e o **Hallmark** em versão enxuta; `eslint.config.mjs` atualizado para ignorar `.agent/**` e `.agents/**`; criados `PRODUCT.md` e `DESIGN.md` na raiz consolidando as regras do `docs/PRD.md`, tokens de `app/globals.css`, navegação de `AppNav.tsx` e os critérios validados na auditoria.
- **Correções P1/P2 e auditoria visual ao vivo (`app/layout.tsx`, `app/(publico)/login/page.tsx`, `app/(publico)/termos/page.tsx`, `src/components/AppLoader.tsx`, `src/components/PendentesNotificacaoProvider.tsx`, `src/components/AppNav.tsx`, `src/components/PartidasClient.tsx`, `src/components/MapaLinksIcones.tsx`, `src/components/ListaJogoClient.tsx`):** liberado zoom em mobile (remoção de `maximumScale: 1`), corrigido contraste de placeholder em `/login` (`3.3:1` → aprovado no `impeccable detect`), ampliado alvo de toque do link de retorno em `/termos` (`min-h-11`), adicionados `aria-hidden="true"` e `motion-reduce:animate-none` em ícones/spinners, substituído `transition-all` por `transition-colors`/`transition-transform` em `AppNav.tsx`, adicionado contorno `ring-1 ring-black/15 dark:ring-white/35` no marcador de cor dos times em `PartidasClient.tsx` (visibilidade do Time Preto no modo escuro), ampliados alvos de toque na barra superior/drawer de `AppNav.tsx` e `MapaLinksIcones.tsx`, e reformulados os itens de Titulares e Suplentes em `ListaJogoClient.tsx` para cards individuais em pílulas arredondadas (`rounded-full`, `h-7`/`h-8` uniformes): linha superior com posição + `nome` completo e `Trash2` circular na extremidade direita; linha inferior com posição (`Linha`/`Goleiro`) + convidado (`Conv. ...`) à esquerda e pagamento (`Pago`/`Pendente`/`No local`) + troca (`Repeat`) circular à direita abaixo da lixeira. Concluída inspeção visual ao vivo (claro/escuro, mobile `390×844` e desktop `1280×800`) em `/login`, `/termos`, `/inicio`, `/lista`, `/partidas` e `/gestao`.
- **Fluxo de envio de comprovante Pix com upload em destaque (`src/components/MinhaInscricaoClient.tsx`):** substituído o `<input type="file">` discreto por área de upload destacada (card com borda tracejada azul, estado de leitura com spinner e card verde de resumo com valor, destinatário, código `E...` e data/hora extraídos automaticamente); os campos manuais de código e data ficam recolhidos por padrão (regra primária = leitura automática) e só abrem automaticamente se o comprovante não tiver o ID legível ou se o jogador tocar no atalho secundário de preenchimento/edição manual. Validado com `npx tsc --noEmit` e `npx eslint` (0 erros).
- **Alerta automático ao ADM quando o pagador do Pix não identifica o jogador (`supabase/migrations/0021_pagamentos_alerta_adm.sql`, `src/domain/pix.ts`, `src/server/validar-comprovante-ia.ts`, `src/server/validar-comprovante-local.ts`, `app/api/inscricoes/[inscricaoId]/comprovante/analisar/route.ts`, `app/api/inscricoes/[inscricaoId]/comprovante/route.ts`, `app/api/jogos/[jogoId]/financeiro/route.ts`, `src/components/FinanceiroGestaoClient.tsx`, `tests/unit/pix.test.ts`):** migration `0021_pagamentos_alerta_adm.sql` aplicada no Supabase (`pagador_comprovante`, `alerta_adm`); IA extrai o nome do pagador (`pagador_nome`), compara contra nome/apelido do jogador sem bloquear terceiros e grava alerta para conferência do ADM quando o comprovante não mostra quem pagou ou quando o pagador diverge do jogador (além de sinalizar valor acima do jogo); exibido em destaque na lista de comprovantes e no topo do modal do Financeiro. Validado com `npm test` (60/60), `npx tsc --noEmit` e `npx eslint` (0 erros).
- **Plano semanal do Mural de Avisos, frases boleiras e Novidades agrupadas (aguardando aprovação local):**
  - `src/domain/mensagens-catalogo.ts` e `src/server/notificacoes.ts`: catálogo `MENSAGENS_PLANO_SEMANAL` com variações boleiras sem palavrão (Plano Pro) e padrão (Free/Basic) para `aquecimento_vespera`, `pre_abertura_hoje`, `lista_completa_dia_jogo` e `partidas_resumo`, sem repetir a última frase enviada.
  - `src/domain/mural.ts`, `app/api/grupos/[grupoId]/avisos/route.ts`, `src/components/MuralAvisosClient.tsx` e `tests/unit/mural.test.ts`: filtro e substituição automática no mural conforme o ciclo semanal (aquecimento na véspera, pré-abertura, apenas o lembrete mais recente durante a captação, limpeza da captação no dia do jogo mantendo status do dia, resumo pós-jogo por até 36h na terça e modo clean na quarta).
  - `src/domain/lembrete-vagas.ts`, `src/server/tick.ts`, `app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts` e `tests/unit/lembrete-vagas.test.ts`: disparo automático de `aquecimento_vespera`, `pre_abertura_hoje`, `lista_completa_dia_jogo` (manhã do dia do jogo antes do prazo de pagamento) e publicação de `partidas_resumo` com o time campeão da noite ao encerrar as partidas do dia.
  - `app/api/superadmin/comunicados/route.ts`, `app/api/me/comunicado-pendente/route.ts` e `src/components/NovidadeModalClient.tsx`: comunicados recentes ativos não se auto-encerram ao publicar um novo; `/api/me/comunicado-pendente` retorna todas as novidades ativas dos últimos 30 dias ainda não lidas e aceita marcação em lote (`comunicadoIds`), exibindo tudo em um único modal agrupado (`Novidades do sistema`).
- **Tela Times sorteados (`src/components/TimesClient.tsx`):**
  - Cards dos 3 times alterados de rolagem horizontal para empilhamento vertical no celular (`grid-cols-1 md:grid-cols-3`).
  - Adicionado botão **Compartilhar no WhatsApp** (abrindo `wa.me/?text=...`) junto ao botão **Copiar**, visível sempre que houver sorteio na tela (incluindo rascunho para ADM/FISCAL).
  - Padronizados os títulos e cores dos cards (e texto do WhatsApp) na tela Times para **Time A**, **Time B** e **Time C**, ignorando nomes/cores de coletes nessa tela.
  - Para ADM/FISCAL/Superadmin, adicionados cards tipo menu (`Sorteio 1`..`Sorteio 4` e `Sorteio Manual` abaixo, quando houver) para alternar e visualizar os times de cada tentativa diretamente na tela `/times`, com botão **Refazer sorteio** (`qtdAutomaticos/limiteAutomaticos`, incluindo **Liberar +2 sorteios**) e botão **Confirmar {Sorteio selecionado}** logo abaixo dos cards.
- **Seleção de sorteios em cards tipo menu (`app/api/jogos/[jogoId]/sorteio-atual/route.ts`, `src/components/SorteioGestaoClient.tsx`):**
  - `GET /api/jogos/[jogoId]/sorteio-atual` passa a retornar `sorteios` (todos os sorteios do jogo ordenados por versão) e aceita `?sorteioId=...` opcional para gestão visualizar/aprovar qualquer tentativa gerada.
  - Em `/gestao/sorteio`, adicionados cards no padrão de menu para `Sorteio 1`..`Sorteio 4` (e `Sorteio Manual` abaixo, quando existir), destacando o card selecionado e o aprovado e abrindo os 3 times correspondentes ao clicar.
