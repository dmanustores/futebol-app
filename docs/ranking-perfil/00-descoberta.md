# Fase 0 — Descoberta e Auditoria (Ranking e Perfil)

**Data:** 07/12/2026  
**Escopo:** Somente leitura (nenhum arquivo do app alterado).  
**Base validada:** `AGENTS.md`, `STATUS.md`, `PRODUCT.md`, `DESIGN.md`, `docs/PRD.md`, `docs/ranking-perfil/PLANO_RANKING_PERFIL_ANTIGRAVITY.md` e código atual em `main`.

---

## 1. Validação de Aderência (Documentação vs. Código Atual)

Antes de responder às 9 perguntas, foram verificadas possíveis divergências entre a documentação e o estado real do repositório:

1. **Estado do Git vs. `STATUS.md` / `PLANO`:** O `STATUS.md` (linha 109) ainda mantém o subtítulo *"Alterações de Interface Validadas Localmente (Aguardando Commit / Push)"* e o plano (seção 0, item 5) cita alterações não commitadas. Na prática, `git status -s` mostra working tree limpo na `main` (apenas `docs/churrasco/` e `docs/ranking-perfil/` não rastreados).
2. **Contagem de testes no `STATUS.md`:** A linha 12 cita `59/59 testes aprovados`, enquanto a linha 147 (última entrega) já registra `60/60`.
3. **Migrations livres:** A pasta `supabase/migrations/` vai até `0021_pagamentos_alerta_adm.sql`. A próxima numeração livre é `0022` (a coordenar com `docs/churrasco/`).
4. **Encerramento automático do dia vs. partida (`tick.ts`):** `encerrarPartidasExpiradasDoJogo` (`src/server/partidas.ts:50-227`) encerra **partidas individuais** expiradas, mas **não** preenche `jogos.partidas_encerradas_em`. Já `executarManutencaoGrupo` (`src/server/tick.ts:79-85`) muda `jogos.status` para `"encerrado"` após `TOLERANCIA_ENCERRAMENTO_JOGO_MS` (2h). Se o ADM/Fiscal não clicar em "Encerrar dia", o jogo encerra automaticamente sem passar pela rota `encerrar-dia` — ponto crítico para a Fase 1.
5. **UI atual do Ranking vs. `DESIGN.md`:** `src/components/RankingClient.tsx` ainda usa emojis (`⚽`, `🎯`, `🏆`, `🔥`, `🥇`, `🥈`, `🥉`), `truncate` nos nomes (linhas 267, 314) e badge âmbar no 1º lugar (linha 303), itens que o `DESIGN.md` passou a proibir após a auditoria visual e que serão corrigidos na Fase 2.

---

## 2. Respostas às 9 Perguntas da Fase 0 (com evidências)

### Pergunta 1 — Como `domain/temporada` e `server/temporada.ts` calculam aproveitamento e ordenação? Qual é o desempate hoje? Goleiros aparecem?

- **Aproveitamento:** Calculado em `src/domain/temporada.ts:63-66` (individual) e `src/domain/temporada.ts:181-184` (ranking do grupo) pela fórmula:
  `partidas > 0 ? Math.round(((vitorias * 3 + empates) / (partidas * 3)) * 100) : 0`.
  Considera apenas partidas com `status = "encerrada"` em que o time alocado do jogador (`sorteio_alocacoes` do sorteio de maior versão com status `confirmado` ou `desatualizado`) foi `timeCasa` ou `timeVisitante` (`src/server/temporada.ts:90-135` e `app/api/grupos/[grupoId]/ranking/route.ts:76-172`).
- **Ordenação e desempate:**
  - No domínio (`src/domain/temporada.ts:202-209`): ordena por `gols DESC` → `assistencias DESC` → `vitorias DESC` → `rodadas DESC` → `apelido ASC` (`localeCompare("pt-BR")`).
  - No cliente (`src/components/RankingClient.tsx:120-133`): ordena dinamicamente pelo filtro selecionado (`gols`, `assistencias`, `vitorias` ou `participacoesGol`) DESC e usa como desempate a mesma cadeia: `gols DESC` → `assistencias DESC` → `vitorias DESC` → `rodadas DESC` → `apelido ASC`.
  - Não há divisão de posição em caso de empate (usa apenas índice `idx + 1` na lista).
- **Goleiros aparecem?** **Sim.** Tanto `app/api/grupos/[grupoId]/ranking/route.ts:32-36` quanto `src/domain/temporada.ts:151-179` incluem todos os membros `ativo` (linha e goleiro) que tenham `rodadas > 0 || partidas > 0 || gols > 0 || assistencias > 0`, sem separar ou ocultar goleiros e sem calcular gols sofridos.

---

### Pergunta 2 — Existe algum dado agregado guardado que sobreviva à exclusão de 90 dias?

- **Não.** A exclusão de 90 dias em `src/server/tick.ts:73-93` executa `DELETE FROM jogos WHERE grupo_id = ... AND data_hora < limite90Dias`.
- Pelas FKs com `ON DELETE CASCADE` em `supabase/migrations/0004_jogos_inscricoes.sql:24` (`inscricoes`), `0007_sorteios.sql:5,29` (`sorteios`, `sorteio_alocacoes`) e `0009_partidas_placares.sql:5,36` (`partidas`, `partida_eventos`), todos os registros de participação, sorteio, placar e eventos são apagados em cascata.
- `app/api/grupos/[grupoId]/historico/route.ts:33-40` também lê diretamente de `jogos` (`status = 'encerrado'`, limite 20).
- Não existe nenhuma tabela de estatísticas agregadas por rodada ou temporada no banco hoje.

---

### Pergunta 3 — Estrutura de `RankingClient`, `CartaJogadorCard` e da página do Perfil: o que reaproveitar? Há testes do domínio?

- **`src/components/RankingClient.tsx` (364 linhas):**
  - Reaproveitar: carregamento via `/api/grupos` + `/api/grupos/${id}/ranking` com `AbortController` (linhas 64-118), seletor de grupo sincronizado com `lerGrupoSalvo()` (linhas 92-98, 171-187), `PageContainer`, `AppLoader`, `VoltarMaisTopo` / `VoltarMaisRodape` e padrão de compartilhamento via `wa.me` (linhas 138-153).
  - Substituir/evoluir: filtros fixos em 4 abas, emojis, `truncate` nos nomes e ausência de período (`Temporada | Mês | Última rodada`), mínimo de rodadas e posição fixa do usuário.
- **`src/components/CartaJogadorCard.tsx` (179 linhas):**
  - Reaproveitar: estrutura visual da carta escura (`#021849` → `#072663` → `#021438`), badge de posição (`GOL`/`LIN`), avatar com inicial, grade 3×2 de atributos e ações `WhatsApp` + `Copiar resumo` com `gerarTextoCartaWhatsapp`.
  - Evoluir: adicionar número da camisa opcional, posições no ranking embaixo das métricas e forma recente (sem depender de dados efêmeros).
- **`app/(app)/perfil/page.tsx` (245 linhas):**
  - Reaproveitar: Server Component com `Suspense`, grid 12 colunas (`col-span-5` esquerda com Hero + `CartaJogadorCard` + Créditos de partida; `col-span-7` direita com `PosicaoPerfilClient`, `TrocarSenhaForm` e `TermoPerfilCard`).
  - Evoluir: adicionar "Meu histórico" ao lado/abaixo de créditos, forma recente, número da camisa, interruptor "Aparecer no ranking" e ação "Excluir minha conta" em `TermoPerfilCard` (Privacidade e LGPD).
- **Card "Sua temporada" no Início (`app/(app)/inicio/page.tsx:237-310`):**
  - Exibe 4 blocos (`rodadas`, `gols`, `assistencias`, `vitorias`) + barra de `aproveitamento`. Já consome `obterEstatisticasTemporadaUsuario`, facilitando incluir a posição do jogador abaixo de cada número.
- **Testes do domínio:** Sim, existe `tests/unit/temporada.test.ts` (103 linhas, 3 casos de teste) cobrindo `calcularResumoTemporada`, `gerarTextoCartaWhatsapp` e `calcularRankingTemporadaGrupo`.

---

### Pergunta 4 — Onde gravar os números ao encerrar o dia: rota `encerrar-dia`, e também o caminho automático (`encerrarPartidasExpiradasDoJogo`)? E ao reabrir o dia?

- **Encerramento manual do dia:** `POST /api/jogos/[jogoId]/partidas/encerrar-dia` (`app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts:15-122`). Finaliza partidas `em_andamento`/`pausada` (linhas 48-94), grava `jogos.partidas_encerradas_em = agoraIso` (linhas 96-99) e registra log `partidas_dia_encerradas` (linhas 105-115). **Ponto principal para gravar `estatisticas_rodada`.**
- **Reabertura do dia:** `DELETE /api/jogos/[jogoId]/partidas/encerrar-dia` (`app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts:129-168`). Apenas limpa `jogos.partidas_encerradas_em = null` e registra log `partidas_dia_reabertas`. Quando o dia for encerrado novamente via `POST`, o `upsert` idempotente recalculará os números daquela `data_jogo` sem duplicar. *(Nota: `app/api/jogos/[jogoId]/reabrir/route.ts` trata apenas de reabrir jogo cancelado por chuva pelo Superadmin, não de partidas do dia.)*
- **Caminho automático:**
  - `encerrarPartidasExpiradasDoJogo` (`src/server/partidas.ts:50-227`), chamada pelo `tick.ts:322` e pelas rotas de partidas ao vivo, encerra **cada partida individual** cujo tempo expirou — ela **não** encerra o dia (`partidas_encerradas_em`).
  - O encerramento automático do **jogo** ocorre em `executarManutencaoGrupo` (`src/server/tick.ts:79-85`), que atualiza `jogos.status = 'encerrado'` após `TOLERANCIA_ENCERRAMENTO_JOGO_MS` (2h).
  - **Conclusão técnica:** A gravação de `estatisticas_rodada` deve ser disparada em **dois lugares**: (1) no `POST .../encerrar-dia` e (2) no `tick.ts` quando `executarManutencaoGrupo` muda o `jogo` para `encerrado` (ou quando houver jogo `encerrado` com partidas encerradas ainda não consolidadas), garantindo que rodadas em que o ADM esqueceu de clicar em "Encerrar dia" não percam histórico antes dos 90 dias.

---

### Pergunta 5 — O que `partida_eventos` registra e como identificar o goleiro de cada time na rodada (`sorteio_alocacoes.papel`)?

- **`partida_eventos`** (`supabase/migrations/0009_partidas_placares.sql:34-44`):
  - `id`, `partida_id` (FK `partidas`), `tipo` (`'gol'` | `'gol_contra'`), `time_beneficiado` (`'A'` | `'B'` | `'C'`), `autor_inscricao_id` (FK `inscricoes`), `assistencia_inscricao_id` (FK `inscricoes`), `segundo_partida`, `criado_por`, `criado_em`.
  - Gols do jogador = eventos com `tipo = 'gol'` e `autor_inscricao_id`.
  - Assistências = eventos com `assistencia_inscricao_id` (em `temporada.ts:141-146` e `ranking/route.ts:179-181`, conta sempre que `assistencia_inscricao_id` está preenchido).
  - Gols sofridos por um time em uma partida = quando o time é `time_casa`, os `gols_visitante` da partida encerrada (ou eventos com `time_beneficiado = time_visitante`); quando é `time_visitante`, os `gols_casa` (ou `time_beneficiado = time_casa`). Usar `gols_casa` / `gols_visitante` da tabela `partidas` é direto e já contempla `gol_contra` a favor do adversário.
- **Identificar o goleiro de cada time na rodada:**
  - `sorteio_alocacoes` (`supabase/migrations/0007_sorteios.sql:27-34`) possui as colunas `sorteio_id`, `inscricao_id`, `time` (`'A' | 'B' | 'C'`) e `papel` (`'goleiro' | 'linha'`).
  - Selecionando o sorteio de maior `versao` com `status IN ('confirmado', 'desatualizado')` do jogo (padrão já usado em `app/api/grupos/[grupoId]/ranking/route.ts:76-127`), basta ler `sorteio_alocacoes.papel === 'goleiro'` por `inscricao_id` e `time`.

---

### Pergunta 6 — Como funciona a anonimização de conta hoje (status do usuário) e o que acontece com o `membro`?

- Implementada em `POST /api/superadmin/usuarios/[usuarioId]/anonimizar` (`app/api/superadmin/usuarios/[usuarioId]/anonimizar/route.ts:14-78`):
  - Bloqueia auto-exclusão de superadmin e anonimização de outro superadmin (linhas 22-41).
  - Atualiza `usuarios` (`0002_auth_grupos.sql:3-14`): `nome = "Usuário removido"`, `telefone = "anon_<16_chars>"`, `email = null`, `status = "bloqueado"` (linhas 43-55).
  - Atualiza `membros` (`0002_auth_grupos.sql:18-30`): `apelido = "Removido"`, `status = "inativo"`, `papel_adm = false`, `papel_fiscal = false` (linhas 57-65). O registro em `membros` **não é apagado**, preservando FKs financeiras e futuras estatísticas sem identificação pessoal.
  - Remove `push_subscriptions` e revoga todas as sessões (`revogarSessoesUsuario(usuarioId)`, linhas 67-68).
  - Registra log `conta_anonimizada_lgpd` (linhas 70-75).
- Impacto no ranking atual: `ranking/route.ts:36` filtra `.eq("status", "ativo")`, então membros inativos/anonimizados já não aparecem no ranking.

---

### Pergunta 7 — Como o plano do grupo (`config.plano`) restringe recursos (padrão do Bot) e como aplicar a Conquistas, se o dono quiser?

- Definido em `src/domain/mensagens-catalogo.ts:6-62` e `src/schemas/grupos.ts:144,689`:
  - `PlanoGrupo = "free" | "basic" | "pro"`, normalizado por `normalizarPlanoGrupo(raw)` (fallback `"pro"`, inclusive convertendo legado `"ultra"` → `"pro"`).
  - Funções puras de gate por recurso:
    - `planoPermiteBotWhatsapp(plano)` (`plano !== "free"`)
    - `planoUsaMensagensBoleiras(plano)` (`plano === "pro"`)
    - `planoPermiteEditarMensagensBot(plano)` (`plano === "pro"`)
    - `planoPermiteGolPorVoz(plano)` (`plano === "pro"`)
- Para aplicar o mesmo padrão a **Conquistas** (caso G7 seja restrito ao Pro ou outro plano), basta adicionar `planoPermiteConquistas(plano: PlanoGrupo): boolean` em `src/domain/mensagens-catalogo.ts` e validar tanto na API quanto na UI a partir de `extrairConfigGrupo(grupo.config).plano`.

---

### Pergunta 8 — O que o Termo diz sobre retenção e como atualizar?

- Em `app/(publico)/termos/page.tsx`:
  - **Seção 3 — Comprovantes e retenção de dados (linhas 48-54):** informa que comprovantes são apagados toda quarta-feira às 23:59 e que *"Jogos e registros com mais de 90 dias, bem como relatos de feedback já resolvidos (e seus prints anexados) há mais de 90 dias, são excluídos automaticamente."*
  - **Seção 4 — Direito de exclusão (linhas 61-66):** informa que o usuário *"pode solicitar ao ADM ou superadmin a remoção da sua conta a qualquer momento"*, com anonimização de nome, telefone e e-mail e manutenção de valores/datas de pagamento até os 90 dias.
- **Como atualizar:**
  - Na Seção 3: explicitar que **estatísticas esportivas agregadas por rodada** (partidas, gols, assistências, vitórias/empates/derrotas e posição/papel em campo, sem dados pessoais além do vínculo ao membro) são mantidas para o histórico da temporada do grupo após a limpeza de 90 dias dos jogos.
  - Na Seção 4: incluir que o próprio jogador pode excluir/anonimizar sua conta diretamente em **Perfil → Privacidade e LGPD**, mantendo apenas registros financeiros pelo prazo legal/operacional de 90 dias e números esportivos anonimizados (`"Removido"`).

---

### Pergunta 9 — Que fluxo existe para o jogador pedir a exclusão da conta hoje?

- **Nenhum fluxo self-service.** Hoje o jogador não consegue excluir nem solicitar exclusão pelo app.
- O card `TermoPerfilCard` (`src/components/TermoPerfilCard.tsx:39-72`) exibe apenas o link para `/termos` e o status/botão de aceite do termo.
- A única rota existente de anonimização é `POST /api/superadmin/usuarios/[usuarioId]/anonimizar` (`app/api/superadmin/usuarios/[usuarioId]/anonimizar/route.ts`), restrita a `superadmin`.

---

## 3. Gate 0 — Decisões Pendentes (G1 a G10)

Responda de forma objetiva para liberar a **Fase 1** (obrigatórias para destravar: **G1, G2 e G6**):

- **G1 (Base de histórico):** Confirma criar a tabela `estatisticas_rodada` gravada ao encerrar o dia (manual no `encerrar-dia` e automático no `tick.ts` quando o jogo encerra), sobrevivendo à limpeza de 90 dias e mantendo números anônimos (`"Removido"`) se a conta for excluída?
- **G2 (Pontuação):** Confirma a regra **Vitória = 3 pts, Empate = 1 pt, Derrota = 0 pts** por partida do time do jogador?
- **G3 (Mínimo para rankings de taxa):** Confirma exigir mínimo de **30% das rodadas do período** (configurável pelo grupo) para rankings de taxa (aproveitamento e médias), exibindo abaixo quem ainda não atingiu?
- **G4 (Abas da v1 do Ranking):** Confirma as 7 abas da v1: **Artilharia, Assistências, Participações em gol (G+A), Pontos, Presença, Campeão da rodada e Goleiros (menos vazado / gols sofridos)**, deixando "Último time" fora da v1?
- **G5 (Empate e desempate):** Confirma que **empate real divide a posição** (ex.: dois jogadores em 2º) e que o critério secundário serve apenas para ordenação, com fórmula e critério descritos na tela?
- **G6 (Perfil do colega e privacidade):** Confirma exibir o perfil do colega em **modal ao tocar no nome no ranking** (sem criar nova rota) e adicionar o interruptor **"Aparecer no ranking"** (ligado por padrão)?
- **G7 (Conquistas):** Na fase opcional de Conquistas, prefere liberar para **todos os planos** ou restringir ao **plano Pro** (como Gol por voz e mensagens boleiras)?
- **G8 (Compartilhar):** Confirma entregar primeiro o **compartilhamento em texto para WhatsApp** no ranking e na carta, deixando geração de imagem (`next/og`) para a fase opcional?
- **G9 (Dados do perfil):** Confirma adicionar **número da camisa opcional (1 a 99)**, deixar foto para depois e **não coletar idade**?
- **G10 (Exclusão de conta pelo jogador):** Confirma adicionar **"Excluir minha conta"** em Perfil → Privacidade e LGPD com `ConfirmDialog`, executando a mesma anonimização da rota atual?
