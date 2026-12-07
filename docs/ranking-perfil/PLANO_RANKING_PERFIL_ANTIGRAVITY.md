# PLANO DE EVOLUÇÃO — Ranking e Perfil do membro (Peneira FC)
**Executor:** Antigravity (agente de código) | **Versão:** 1.0 | **Produto:** pt-BR
**Base:** `docs/PRD.md`, `STATUS.md`, `PRODUCT.md`, `DESIGN.md` (06/12/2026) + rota do ranking, `tick.ts` e migrations lidos + referência visual de outro app (vídeo de tela do FutBora)

> Copie este arquivo para `docs/ranking-perfil/`. Não implemente nada antes dos gates ⛔.

---

## 0. REGRAS DE OPERAÇÃO

O app roda com **jogadores reais no celular**. O ranking e a Carta do Jogador constam como concluídos no `STATUS.md`; o dono pediu **explicitamente** a evolução deles.

1. O `docs/PRD.md` e o `STATUS.md` são a fonte de verdade (o `STATUS.md` é o mais recente). **Nenhuma rota ou menu novo** sem atualizar `docs/PRD.md` e `PRODUCT.md` (por isso o perfil do colega será um modal, sem rota nova). Caso algo não esteja descrito, **pergunte**.
2. Leia o `AGENTS.md` e a documentação do Next em `node_modules/next/dist/docs/` (Next 16.4.6, `cacheComponents`) antes de codar. O bloco "Report Next.js feedback" do `AGENTS.md` é gerado pelo `next dev`, não faz parte deste plano e fica a critério do dono.
3. Siga `.agent/rules/validacao-projeto.md` e as skills do projeto (`tdd`, `code-review`, `qa-seguranca`). Ao fim de cada fase, atualize o `STATUS.md` e rode o Impeccable nas telas alteradas.
4. Trabalhe **por fases**; ao fim de cada uma gere o relatório (seção 11) e **pare no gate**. A Fase 0 é **somente leitura**.
5. O `STATUS.md` lista alterações validadas e **não commitadas**. Confirme o estado do `git` com o dono e use branch própria.
6. **Não copie o visual do app de referência** (vidro, degradês neon, cartas douradas). Siga o `DESIGN.md`: cards `rounded-2xl` com borda e `shadow-xs`, botões e campos `rounded-xl` com alvo de 44 px, badges `rounded-full` com cores semânticas, `transition-colors`, `motion-reduce:animate-none`, ícones só do `lucide-react` via `uiTokens.ts`, sem emoji como ícone, valores e quantidades em `font-mono`, placeholder com contraste ≥ 4,5:1, sem `truncate` em cards, reuso de `PageContainer`, `AppLoader` e `ConfirmDialog`. Amarelo/âmbar significa "atenção" no projeto: **não usar dourado para o 1º lugar**; destaque com ícone `Trophy`/`Medal` e o azul da marca.
7. **Nada de métrica inventada** (`PRODUCT.md`): todo número vem de dado real e tem fórmula visível ("Como é calculado").
8. **Privacidade (LGPD):** nunca mostrar a outro jogador telefone, estrelas, advertências, pagamento ou faltas. Nenhum dado real em testes ou logs.
9. **Migrations:** próxima numeração livre da pasta (coordene com o plano do Churrasco, que também usa as próximas), idempotentes, cabeçalho `-- Etapa N: ...`, aplicadas **à mão pelo dono**. Tabela nova: RLS ativo, sem políticas, acesso só pelo servidor.
10. **Rotas:** guards existentes (`exigirSessao`, `exigirPermissaoGrupo`), Zod em `src/schemas`, `jsonOk`/`jsonErro`, `connection()` nos GET, `registrarLog` nas alterações. Lógica pura em `src/domain` com testes em `tests/unit/*.test.ts`.

---

## 1. O QUE O APP DE REFERÊNCIA FAZ E A DECISÃO PARA O PENEIRA

Visto no vídeo (96 s, quadros a cada 4 s: telas curtas podem ter passado despercebidas):

| No app de referência | Decisão para o Peneira |
|---|---|
| Ranking com abas de categorias: Artilheiros, Assistência, Xerifão (desarmes), Goleiro, Times, Campeão, Último time, Fominha, Rei dos Pontos, Menos Vazado, Cartões | **Adotar:** Artilharia, Assistências, Participações em gol, Pontos, Presença, Campeão da rodada e Goleiros (gols sofridos). **Fora da v1:** Xerifão e Cartões (exigem registrar novos eventos durante o jogo; e advertência do Peneira é outra coisa). **Último time:** fora da v1 (pode virar opção do grupo) |
| Linha do ranking: posição, tag "LÍDER", nome, números em chips (jogos, pontos, por jogo), número grande à direita; **empate divide a posição** | **Adotar** |
| Texto de uma linha explicando cada ranking | **Adotar** (fórmula visível) |
| Filtro de ano e período | **Adotar:** Temporada, Mês e Última rodada |
| Ranking mundial entre rachas, busca e paginação (1.075 jogadores) | **Não adotar:** os grupos são isolados (PRD) e os do Peneira são pequenos |
| Botão Compartilhar no ranking e na carta | **Adotar** (texto primeiro, imagem depois) |
| Home "Sua temporada" com a **posição** embaixo de cada número | **Adotar** |
| XP, níveis e Conquistas (bloqueadas por plano Pro) | **Adaptar:** conquistas por regra objetiva; XP **não** (parece arbitrário) |
| "Complete seu perfil": apelido, camisa, idade, posição, WhatsApp; foto | **Adaptar:** número da camisa opcional; foto fica para depois (LGPD e armazenamento); **idade não coletar** |
| Retrospectiva do ano | **Adaptar** (futuro, depende da base de números) |
| Privacidade com exclusão permanente da conta | **Adotar:** exclusão pelo próprio jogador (hoje só via ADM) |
| Carteira, Pay, sócio, anúncios | Fora do escopo |

---

## 2. ESTADO ATUAL E ACHADO CRÍTICO

| Fato | Evidência | Consequência |
|---|---|---|
| O ranking calcula, a cada requisição, a partir dos jogos **do ano** (`inicioAnoIso`): inscrições, sorteios, partidas e eventos | `app/api/grupos/[grupoId]/ranking/route.ts` | Carga cresce com o uso |
| O `tick` **apaga jogos com mais de 90 dias**, e a exclusão apaga em cascata inscrições, sorteios, partidas e eventos | `tick.ts`, migrations | O "Temporada 2026" na prática cobre só ~90 dias. **Cada semana apaga mais histórico** |
| Hoje o ranking tem gols, assistências, vitórias, rodadas e aproveitamento | rota, `domain/temporada` | Pontos, presença, campeão e goleiros precisam de dados já existentes (placar, time por rodada, papel de goleiro) |
| Convidados não entram no ranking (usa `membro_id`) | rota | Mantém |
| O ranking nunca expõe estrelas | rota | Regra a manter |

`src/server/temporada.ts` e os componentes `RankingClient` e `CartaJogadorCard` **não foram lidos**.

---

## 3. FASE 0 — AUDITORIA (SOMENTE LEITURA)

Responda com evidência (arquivo e linha):
1. Como `domain/temporada` e `server/temporada.ts` calculam aproveitamento e ordenação? Qual é o desempate hoje? Goleiros aparecem?
2. Existe algum dado agregado guardado que sobreviva à exclusão de 90 dias?
3. Estrutura de `RankingClient`, `CartaJogadorCard` e da página do Perfil: o que reaproveitar? Há testes do domínio?
4. Onde gravar os números ao **encerrar o dia**: rota `encerrar-dia`, e também o caminho automático (`encerrarPartidasExpiradasDoJogo`)? E ao **reabrir** o dia?
5. O que `partida_eventos` registra (gol, gol contra, assistência) e como identificar o goleiro de cada time na rodada (`sorteio_alocacoes.papel`)?
6. Como funciona a anonimização de conta hoje (status do usuário) e o que acontece com o `membro`?
7. Como o plano do grupo (`config.plano`) restringe recursos (padrão do Bot) e como aplicar a Conquistas, se o dono quiser?
8. O que o Termo diz sobre retenção e como atualizar?
9. Que fluxo existe para o jogador pedir a exclusão da conta hoje?

**Entregável:** `docs/ranking-perfil/00-descoberta.md`.
### ⛔ GATE 0
Apresente o relatório e as decisões G1 a G10. **Pare.**

---

## 4. DECISÕES (GATE A)

| ID | Decisão | Recomendação |
|---|---|---|
| G1 | Guardar números por jogador e por rodada ao encerrar o dia (sem dados pessoais além do vínculo ao membro) | **Sim, com urgência** (cada semana perde histórico). Números ficam enquanto o membro existir; ao anonimizar a conta, ficam sem nome |
| G2 | Pontos por partida do time do jogador | Vitória 3, empate 1, derrota 0 (confirmar com o grupo) |
| G3 | Mínimo de rodadas para rankings de taxa (aproveitamento, média) | 30% das rodadas do período, configurável |
| G4 | Rankings da v1 | Artilharia, Assistências, Participações em gol, Pontos, Presença, Campeão da rodada e Goleiros. "Último time" fora |
| G5 | Posição e desempate | Empate real divide a posição; critério secundário só para ordenar e fica descrito na tela |
| G6 | Perfil do colega | Modal ao tocar no nome no ranking (sem rota nova); interruptor "Aparecer no ranking", ligado por padrão |
| G7 | Conquistas | Por regra objetiva, com condição visível; fase opcional. Disponível a todos os planos ou só Pro? |
| G8 | Compartilhar | Texto para WhatsApp primeiro; imagem na fase opcional |
| G9 | Dados do perfil | Número da camisa opcional (1 a 99); foto depois; **não coletar idade** |
| G10 | Exclusão de conta pelo jogador | Sim, com `ConfirmDialog` e anonimização igual à atual |

### ⛔ GATE A
Sem G1, G2 e G6 respondidas, não inicie a Fase 1.

---

## 5. MODELO DE DADOS (proposta; ajustar à Fase 0)

- **`estatisticas_rodada`:** `grupo_id`, `membro_id` (FK `membros`), `data_jogo` (date, **sem FK para `jogos`**, que é apagado), `papel` (`linha` | `goleiro`), `partidas`, `vitorias`, `empates`, `derrotas`, `gols`, `assistencias`, `gols_sofridos` (goleiro), `time_campeao` (boolean). Único `(membro_id, data_jogo)`. RLS ativo, sem políticas.
- **Gravação:** função idempotente (`upsert`) chamada ao encerrar o dia (manual e automático) e **recalculada** quando o dia é reaberto e encerrado de novo.
- **Backfill:** script único, executado pelo dono, para os jogos que ainda existem (últimos 90 dias), **antes** de ativar a exclusão de mais registros.
- **`membros`:** `mostrar_no_ranking` (boolean, padrão `true`) e `numero_camisa` (smallint, 1 a 99, nulo).
- **Fase opcional:** `conquistas_membros` (`membro_id`, `codigo`, `conquistada_em`).

---

## 6. ESPECIFICAÇÃO FUNCIONAL

### 6.1 Ranking (`/ranking`, rota existente)
- Abas em carrossel horizontal, cada uma com ícone e alvo de 44 px; abaixo, **uma linha explicando** o ranking e a fórmula.
- Seletor de período: **Temporada | Mês | Última rodada**.
- Linha: posição, nome (sem `truncate`), badge "Líder", chips em `font-mono` (jogos, pontos, por jogo) e a métrica principal à direita. Top 3 com ícone `Trophy`/`Medal` e destaque no azul da marca.
- **Minha posição sempre visível** (fixa no rodapé da lista quando fora da tela) e minha linha destacada.
- Rankings de taxa só incluem quem atingiu o mínimo (G3); os demais aparecem abaixo, com aviso.
- Variação de posição desde a rodada anterior (ícones de seta do `lucide-react`).
- "Destaques da rodada" ao encerrar o dia (artilheiro, mais assistências, time campeão), enviados ao Mural e ao Bot (`!ranking`).
- Botão **Compartilhar** (texto para WhatsApp).
- Estados de carregamento em esqueleto, vazio com mensagem clara; sem paginação nem busca.

### 6.2 Início
No card "Sua temporada", mostrar a **posição no grupo** embaixo de jogos, pontos, gols e assistências ("3º").

### 6.3 Perfil
- Carta com posições no ranking e **forma recente** (últimas 5 rodadas: V/E/D, gols, assistências).
- Número da camisa opcional, mostrado na carta.
- **Meu histórico** (só meu): presença e pagamento das últimas rodadas, ao lado dos créditos.
- Interruptor "Aparecer no ranking".
- **Excluir minha conta** em Privacidade, com `ConfirmDialog`.
- Cartão "Complete seu perfil" só aparece enquanto faltar algo.

### 6.4 Modal do colega
Apelido, posição, camisa, números do ranking, forma recente e (fase opcional) conquistas. **Nunca** telefone, estrelas, advertências, pagamento ou faltas.

---

## 7. ARQUIVOS (a confirmar na Fase 0)

**Novos:** migration, `src/domain/ranking/*` (pontos, desempate, mínimo, posição), `src/server/estatisticas.ts`, componente do modal do colega e testes.
**Edições:** rotas `encerrar-dia` e o caminho de encerramento automático, rota do ranking, `RankingClient`, `CartaJogadorCard`, card "Sua temporada" no Início, página do Perfil, `Termo`, `docs/PRD.md`, `PRODUCT.md` e `STATUS.md`.

---

## 8. FASES

Antes de cada gate: `npx tsc --noEmit`, `npm test`, `npm run lint`, `npm run build`, e atualizar `STATUS.md`.

### Fase 1 — Base de números (M, **urgente**)
- Dado um dia encerrado, quando o encerramento termina (manual ou automático), então cada jogador tem uma linha com partidas, resultados, gols, assistências e papel.
- Dado o dia reaberto e encerrado de novo, então os números são recalculados sem duplicar.
- Dado o backfill, então os jogos dos últimos 90 dias aparecem na tabela.
- Dado a exclusão de jogos com mais de 90 dias, então os números continuam.
- Teste de regressão: o ranking atual continua igual.
### ⛔ GATE 1

### Fase 2 — Ranking v2 (M)
- Dado o cenário de teste da seção 9, quando abre cada aba, então a ordem e os empates batem.
- Dado um jogador abaixo do mínimo de rodadas, então ele não aparece no ranking de taxa.
- Dado o jogador logado, então sua posição aparece fixa e destacada.
- Dado o botão Compartilhar, então o texto sai pronto para WhatsApp.
### ⛔ GATE 2

### Fase 3 — Perfil v2 (M)
- Posições na carta e no Início; forma recente; camisa; interruptor "Aparecer no ranking"; modal do colega; meu histórico; exclusão de conta.
- Dado um jogador com "Aparecer no ranking" desligado, então ele some das listas e do modal dos outros.
- Dado o modal do colega, então a resposta da API **não contém** telefone, estrelas, advertências nem pagamento.
- Dado "Excluir minha conta", então a conta é anonimizada como hoje e os números ficam sem nome.
### ⛔ GATE 3

### Fase 4 — Opcionais (só se pedir)
Conquistas por regra objetiva, compartilhar a carta como imagem (`next/og`, sem serviço externo), retrospectiva do ano, foto de perfil, "Último time" como opção do grupo.

---

## 9. TESTES

- **Domínio (golden):** 3 jogadores em 6 rodadas: A e B empatados em gols e desempatados por assistências; C com 100% de aproveitamento em 1 rodada (abaixo do mínimo, fora do ranking de taxa); empate real dividindo a posição; goleiro com gols sofridos por partida.
- **Rotas:** um teste por papel; a resposta do modal e do ranking **nunca** traz telefone, estrelas, advertências ou pagamento.
- **Regressão:** inscrição, pagamento, caixa, tick, sorteio e partidas ao vivo continuam iguais.
- **Layout:** Impeccable em 390×844 e 1280×800, claro e escuro; alvos de 44 px; carrossel de abas acessível por teclado.

---

## 10. ROLLOUT

1. O dono aplica a migration e roda o backfill **o quanto antes**: cada dia de espera apaga histórico.
2. Fase 1 é invisível ao jogador; as telas novas só sobem depois do Gate 2.
3. Rollback: reverter as telas; a tabela de números pode ficar (não afeta nada) ou ser apagada.

---

## 11. RELATÓRIO E PROMPT

```
## 1. O que foi feito (arquivos e commits)
## 2. Evidências (comandos e resultado dos testes)
## 3. Desvios do plano e motivo
## 4. Problemas encontrados (| # | Seção | Problema | 🔴🟡🟢 | Correção |)
## 5. Decisões pendentes (máx. 10, objetivas)
## 6. Próxima fase: escopo e esforço (P/M)
```

**Pare e pergunte quando:** o código real contradisser este plano; a mudança exigir alterar jogos, caixa ou pagamentos; G1, G2 ou G6 não estiverem respondidas; a gravação ao encerrar o dia alterar o comportamento atual de partidas ao vivo.

**Prompt inicial (colar no Antigravity):**
```
Leia AGENTS.md, STATUS.md, PRODUCT.md, DESIGN.md, docs/PRD.md e
docs/ranking-perfil/PLANO_RANKING_PERFIL_ANTIGRAVITY.md.
Execute SOMENTE a Fase 0 (seção 3): leitura, sem alterar nenhum arquivo do app.
Gere docs/ranking-perfil/00-descoberta.md respondendo às 9 perguntas com evidência
(arquivo e linha). Liste G1 a G10 como perguntas objetivas e pare no Gate 0.
```

---
**Fim do documento.** Não inicie a implementação sem aprovação explícita em cada gate.
