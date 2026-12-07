# PLANO DE VALIDAÇÃO E IMPLANTAÇÃO — Módulo Churrasco (Peneira FC)
**Executor:** Antigravity (agente de código) | **Versão:** 1.3 | **Produto:** pt-BR | **Moeda:** BRL
**Base:** `churras.md` v1.1 + `docs/PRD.md` v1.1 + migrations 0001–0017 + código lido (guards, caixa, tick, rotas da API)

> Este documento **substitui** a seção 0 do `churras.md` v1.1. Não implemente nada antes dos gates ⛔.
> Copie este arquivo e o `churras.md` para `docs/churrasco/` no repositório.

---

## 0. REGRAS DE OPERAÇÃO

Você valida a viabilidade e, depois de aprovado, implanta o módulo **Churrasco** no app já em produção (Next.js + Supabase, multi-grupo).

1. O `docs/PRD.md` é a referência única do projeto. **Caso não esteja descrito nele nem aqui, não invente regra: pergunte** (regra do próprio PRD).
2. Antes de escrever código, leia o `AGENTS.md` da raiz e a documentação do Next em `node_modules/next/dist/docs/` (Next 16.4.6 com `cacheComponents`). O bloco "Report Next.js feedback" do `AGENTS.md` é gerado pelo `next dev`, não faz parte deste plano e fica a critério do dono do projeto.
3. Trabalhe **por fases**. Ao fim de cada uma, gere o relatório (seção 12) e **pare no gate**.
4. A Fase 0 é **somente leitura**: o único que você cria são arquivos em `docs/churrasco/`.
5. Não assuma. O que inferir vai marcado `[ASSUNÇÃO]`; o que confirmar vai com evidência (arquivo e linha).
6. Não altere tabelas, rotas ou telas existentes (Jogos, Caixa, Pagamentos) sem migration reversível, teste e aprovação no gate.
7. **Migrations:** próxima numeração livre é **0018**. Já existem números repetidos (0009, 0010, 0011 têm dois arquivos cada): não repita. As migrations são aplicadas à mão no SQL Editor, em ordem, então cada uma deve ser idempotente (`if not exists`, `create or replace`) e ter cabeçalho `-- Etapa N: ...` no padrão existente.
8. **Toda tabela nova:** `enable row level security`, sem políticas públicas, com `grupo_id` e acesso só pelo servidor (`getDb()`).
9. **Toda rota nova:** carregue a entidade, pegue o `grupo_id` e chame `exigirPermissaoGrupo(grupoId, "membro" | "fiscal" | "adm")`. Valide o corpo com Zod (`src/schemas`), responda com `jsonOk`/`jsonErro(msg, status, codigo)`, use `connection()` nos GET e grave `registrarLog` (antes/depois) em toda alteração.
10. **Concorrência:** use função SQL `plpgsql` `security definer`, com `for update` na linha do evento e retorno `jsonb { ok, erro, codigo }` (padrão de `inscrever`). Para evitar duplicidade por clique duplo ou retry, use `idempotency_key` com índice único parcial (padrão de `caixa_movimentacoes` e `partida_eventos`).
11. **Dinheiro:** banco em `numeric(10,2)` (reais), como no resto do app. Os cálculos do domínio usam **centavos inteiros** e convertem só na fronteira.
12. **Lógica pura** em `src/domain/churrasco/` (calculadora, rateio, rodízio), com testes em `tests/unit/*.test.ts` (`npm test` usa `node --test`). `[ASSUNÇÃO]` os testes não resolvem o alias `@/`: mantenha o domínio sem esse import até confirmar na Fase 0.
13. **Telas:** `page.tsx` fina com `Suspense` + componente `*Client` em `src/components`, mobile-first, usando só as classes de cor já mapeadas no modo escuro de `globals.css` (ou adicionando a sobrescrita correspondente).
14. **Feature flag** em `grupos.config` (`churrasco_ativo`, padrão desligado), lida por `extrairConfigGrupo`.
15. Nenhum dado real em testes ou logs. Telefone nunca aparece no módulo: use o `apelido`.
16. O **cálculo de quantidades não usa IA**. (O comprovante Pix já usa IA no fluxo existente de pagamento e será reaproveitado como está.)

---

## 1. CONTEXTO E ESTADO ATUAL (já levantado)

| Fato | Evidência | Consequência para o Churrasco |
|---|---|---|
| ADM e FISCAL são **exclusivos** por constraint; ADM ⊇ FISCAL; superadmin passa em tudo | `0003`, `guards.ts` | Matriz de permissões da seção 9. Sem "dupla checagem" hoje |
| FISCAL é operacional (liberar lista, presença, sorteio, logs, ver caixa e financeiro); ADM mexe em dinheiro e configuração (caixa, estorno, contestação, remoção, config) | PRD seção 3, rotas | O churrasco segue a mesma divisão |
| **Ninguém marca Pix como pago manualmente.** O Pix fica pago quando o jogador envia comprovante com código E2EID válido e passa na análise de IA. ADM só contesta ou estorna. Estorno é marcação, não transfere dinheiro | PRD 3 e 7, rota `comprovante` | A cobrança do rateio segue **o mesmo modelo** (nada de "FISCAL confirma pagamento") |
| Caixa mensal: o Pix dos jogos entra **automaticamente**, lido de `pagamentos` pela `data_hora_pix` do mês. Movimentações manuais: só ADM, só em mês **aberto**, com `idempotency_key`. Fechar grava snapshot; reabrir apaga o snapshot. Excluir movimentação é permitido em mês aberto | `caixa.ts`, rotas de caixa, `0009`, `0017` | Pix do churrasco **não** entra sozinho no caixa (ver D2) |
| O código E2EID tem índice único parcial só em `pagamentos`; há também 1 pagamento ativo por inscrição | `0012`, `0016` | Tabela nova exige unicidade do E2EID entre as duas tabelas (spike) |
| `pagamentos` está amarrada a `inscricoes`/`jogos` e a leitura do caixa depende disso | `caixa.ts` | Não estender `pagamentos`; criar tabela própria |
| RLS ativo e sem políticas em todas as tabelas; acesso só com `service_role` | migrations | Autorização vive só no código das rotas |
| Retenção: `tick` apaga jogos com mais de 90 dias; comprovantes saem na quinta 00:00; o Termo promete isso | `tick.ts`, PRD 12, `/termos` | Churrasco precisa de retenção própria e de atualização do Termo (D10) |
| `tick` é idempotente: cron externo a cada 5 min + chamada antes das rotas do jogo | `tick.ts`, PRD 4.3 | Fechamento de prazo e lembretes do churrasco entram no tick |
| Convidados existem em jogos (`convidado_por_membro_id`, nome, Pix obrigatório) | `0013` | Referência para acompanhantes (D8) |
| Notificações: `criarAvisoENotificar` + `caminhoDestinoAviso(tipo, grupoId)` + textos do bot por plano | rotas | Tipos novos precisam ser registrados nesses pontos |

### Arquivos ainda **não** vistos (pendência da Fase 0)
`src/domain/caixa.ts` (categorias), `src/domain/pix.ts` (janela temporal usa a data do jogo), `src/server/validar-comprovante-ia.ts` (valida valor e chave Pix do grupo), `src/server/storage.ts` (limpeza por jogo), `src/server/logs.ts`, `src/server/notificacoes.ts`, `src/schemas/grupos.ts`, `src/domain/mensagens-catalogo.ts`, `tests/unit/`, componentes de navegação (`AppNav`, `GestaoTabs`).

---

## 2. FASE 0 — DESCOBERTA RESTANTE (SOMENTE LEITURA)

Leia os arquivos pendentes acima e responda, com evidência:
1. Quais são as categorias do caixa? Existe (ou pode existir) uma categoria "churrasco"?
2. A janela temporal de `validarJanelaTemporalPix` e a análise de IA aceitam um Pix feito **depois** do evento e com valor diferente de `jogos.valor`? O que precisa ser parametrizado?
3. A limpeza de comprovantes remove por prefixo de jogo? Um prefixo `grupo/churrasco/evento/...` seria limpo, ignorado ou apagado por engano?
4. `registrarLog`, `criarAvisoENotificar` e `caminhoDestinoAviso`: assinaturas e onde registrar tipos novos.
5. Os testes unitários importam com `@/` ou relativo?
6. Onde adicionar o item "Churrasco" na navegação e no hub de Gestão.
7. Em `GET /api/grupos/[grupoId]/membros`, o telefone é devolvido a qualquer membro ativo (diverge do PRD 12.4). Registre como observação fora do escopo.

**Entregável:** `docs/churrasco/00-descoberta.md` (respostas, conflitos, riscos, perguntas).

### ⛔ GATE 0
Apresente o relatório e as decisões D1 a D11. **Pare.**

---

## 3. DECISÕES OBRIGATÓRIAS (GATE A)

Registre as respostas em `docs/churrasco/01-decisoes.md`. A coluna "Recomendação" é só sugestão.

| ID | Decisão | Opções | Recomendação |
|---|---|---|---|
| D1 | Perfis do churrasco | Mapa da seção 9 | FISCAL+ADM: operação do evento. ADM: dinheiro. Sem dupla checagem |
| D2 | Como o dinheiro do churrasco entra no caixa | (a) ADM lança à mão no mês aberto; (b) o sistema cria a movimentação com `idempotency_key` `churrasco:<evento>:<cobranca>`; mês fechado bloqueia com aviso "reabra o mês" | (b), em categoria própria. Definir se saldo negativo gera alerta |
| D3 | Pagamento do rateio | Seguir o PRD: Pix com comprovante validado = pago; dinheiro/cartão = "no local"; ADM contesta e estorna; reembolso é **registro**, sem transferência | Sim, em tabela própria reaproveitando `src/domain/pix`, a análise de comprovante e o storage |
| D4 | Desconto para quem não bebe | (a) preço único; (b) "tarifa sem álcool" declarada abertamente; (c) rateio por categoria | (b). Valor diferente por membro **revela** a escolha: não prometer sigilo |
| D5 | Origem da compra | `DOACAO` (fora do rateio) / `ADIANTADO` (membro compra e é compensado) / `CAIXA` | Os três |
| D6 | Check-in (`compareceu`) | FISCAL ou ADM marcam, como na presença de jogos; permitir quem chegou sem confirmar | Sim |
| D7 | Fechamento do prazo de confirmação | Automático pelo `tick` ou manual | Automático; ADM reabre |
| D8 | Acompanhantes | Só contagem (adulto/criança) ou nome, como em convidados | Só contagem na v1; paga quem convida |
| D9 | FISCAL/ADM confirmam presença por outro membro | Sim ou não | Sim, com log |
| D10 | Retenção e LGPD | Dados por membro (confirmações, flags, cobranças) seguem 90 dias; agregados **sem identificação** (sobras por categoria) ficam para a Fase 4; atualizar o Termo | Concordar |
| D11 | Disponibilidade | Flag por grupo em `config` e/ou por plano | Flag por grupo |

### ⛔ GATE A
Sem D1 a D5, não inicie a Fase 0B.

---

## 4. CORREÇÕES AO `churras.md` v1.1 (APLICAR ANTES DE CODAR)

| # | Seção v1.1 | Alteração |
|---|---|---|
| 1 | 4, 7, 10.4 | Perfis `Admin/Membro` → `ADM`, `FISCAL`, `Membro`, conforme a seção 9. Rateio em estados `PREVIA → LIBERADO → QUITADO / CANCELADO`; ADM gera e libera |
| 2 | 6.8, 10.4 | Entradas e saídas no caixa conforme D2, com `idempotency_key` e tratamento de mês fechado |
| 3 | 10.1, RN09, RN12 | Cobrança segue o modelo de pagamento do PRD (D3). Reembolso e estorno como registro, sem transferência de dinheiro |
| 4 | 6.4, 10.2, RN09 | `origem_compra`: `DOACAO`, `ADIANTADO`, `CAIXA`. RN09 só vale para `ADIANTADO`. Validar combinação por `modelo_custo` |
| 5 | 6.2, 12, 10.3 | Resolver a D4. Flags (`bebe_alcool`, `come_carne`, opção de tarifa) ocultas no servidor para quem não é o dono, no padrão de `estrelas`. Agregados só com ≥ 3 pessoas |
| 6 | 7, 10.4 | Rateio versionado e idempotente. Correção depois de liberado gera **ajuste (delta)**; nunca apaga o que foi pago |
| 7 | 13 (Fase 3) | Critério correto: soma **bruta** = `custo_total`; soma **líquida** (com negativos) + resto = Σ custo dos itens `CAIXA` |
| 8 | 5.1 | T1 mostra faixa por perfil (bebe / não bebe / criança), não "R$ por pessoa" único |
| 9 | 6.3 | `preco_referencia` no catálogo; alerta se a estimativa passar do `orcamento_max` (ou remover o campo) |
| 10 | RN02 | `TALVEZ` entra com **0%** por padrão; percentual opcional por evento |
| 11 | 9.2, 9.4, 13 | Usar o teste fixo da seção 7. Critério da Fase 2 valida só a saída base (sem ajuste) |
| 12 | 6.6, 9.3, 9.4 | `desvio_pct = (consumido − comprado) / comprado` (positivo = faltou) em todo o documento |
| 13 | 9.2 | Ordem fixa dos multiplicadores, teto global 1,5× e arredondamento para cima à embalagem |
| 14 | 6.2, 10.3 | Histórico de respostas, check-in e regra para quem chegou sem confirmar |
| 15 | 6.4, 5.2 | Atribuição por quantidade (`item_atribuicoes`); itens separados |
| 16 | 5.3, RN10 | Rodízio por **valor estimado**, só entre confirmados; novato recebe a média; registrar a semente |
| 17 | 6.4, 12 | Comprovante em bucket privado, URL assinada de 5 min, limpeza na quinta 00:00 (como nos jogos), prefixo próprio |
| 18 | 12 | Auditoria via `registrarLog` (somente inserção) para confirmações, check-in, itens, rateio, cobranças e estornos |
| 19 | 9.1, Fase 4 | Ajuste por histórico **determinístico** (média ponderada dos desvios, limitada a 0,8–1,2). IA fora |
| 20 | 6 | Valores `numeric(10,2)`; cálculo em centavos; fuso `America/Sao_Paulo` |
| 21 | 11 | Lembretes e fechamento de prazo executados pelo `tick`; tipos de aviso novos registrados em `caminhoDestinoAviso` |

---

## 5. MODELO DE DADOS ALVO (migrations 0018+)

Nomes são sugestões. Adapte ao padrão do projeto e ao que a Fase 0 mostrar.

| Tabela | Campos principais / restrições |
|---|---|
| `churrasco_eventos` | `grupo_id`, `data_hora`, `local`, `status`, `modelo_custo`, `orcamento_max`, `fechamento_automatico`, parâmetros por pessoa e clima/duração |
| `churrasco_confirmacoes` | `evento_id`, `membro_id`, `resposta` (VOU/TALVEZ/NAO_VOU), `adultos_extras`, `criancas`, `bebe_alcool`, `come_carne`, `compareceu`, `checkin_por`. Único `(evento_id, membro_id)` |
| `churrasco_confirmacao_hist` | `confirmacao_id`, `resposta_anterior`, `resposta_nova`, `em`, `por` |
| `churrasco_catalogo` | `grupo_id`, nome, categoria, unidade, `preco_referencia`, `embalagem_qtd`, `participacao_categoria`, `regra_calculo` |
| `churrasco_itens` | `evento_id`, `catalogo_id` (ou avulso), `origem_compra`, `qtd_sugerida`, `qtd_final`, `custo_real`, `status` |
| `churrasco_item_atribuicoes` | `item_id`, `membro_id`, `qtd`, `status`; trava por RPC |
| `churrasco_rateios` | `evento_id`, `versao`, `status`, `config_snapshot`, `gerado_por`, `liberado_por`, `total_bruto`, `total_liquido`, `resto`. Único `(evento_id, versao)` |
| `churrasco_cobrancas` | `rateio_id`, `grupo_id`, `membro_id`, `unidades`, `valor_bruto`, `credito`, `valor_liquido`, `tipo` (COBRANCA/REEMBOLSO/ESTORNO), `forma_pagamento`, `status_pagamento`, `codigo_transacao`, `data_hora_pix`, `comprovante_path`, `contestado`, `estornado`, `idempotency_key` |
| `churrasco_sobras` | agregado por evento e categoria (sem membro): `qtd_comprada`, `qtd_consumida`, `desvio_pct` |

**Funções SQL (padrão `inscrever`):** `churrasco_assumir_item`, `churrasco_responder_presenca`, `churrasco_gerar_rateio`. Todas com `for update` no evento e retorno `jsonb { ok, erro, codigo }`.

---

## 6. CALCULADORA (`src/domain/churrasco/calculadora.ts`)

Ordem de aplicação `[PROPOSTA — confirmar no Gate A]`:
1. Base por pessoa (tabela 9.2 do v1.1).
2. Multiplicador de clima.
3. Multiplicador de duração (> 5 h: +10% por hora extra, máx. ×1,4).
4. Margem de segurança (+5% em carne e bebidas).
5. Ajuste por histórico de sobras (Fase 4, limitado a 0,8–1,2).
6. Teto global: resultado final ≤ 1,5× a base.
7. Arredondar **para cima** à embalagem de compra.

---

## 7. TESTES FIXOS (`tests/unit/churrasco-*.test.ts`)

### 7.1 Calculadora (sem ajuste de histórico, sem arredondar embalagem)
Entrada: 17 adultos que bebem, 5 adultos que não bebem, 3 crianças, todos comem carne, `CALOR`, 5 h.

| Item | Cálculo | Esperado |
|---|---|---|
| Carne total | (22 × 450 g + 3 × 225 g) × 1,05 | 11,10 kg |
| Carne bovina (50%) | | 5,55 kg |
| Frango (25%) | | 2,78 kg |
| Porco/linguiça (25%) | | 2,78 kg |
| Cerveja | 17 × 4,5 × 1,2 × 1,05 | 96,39 → **97 latas** |
| Refri/água | 25 × 0,75 L × 1,3 × 1,05 | 25,6 L |
| Gelo | 25 × 1,5 kg × 1,5 | 56,25 kg |
| Carvão | 25 × 0,4 kg | 10 kg |
| Pão de alho | 22 × 1,5 + 3 × 1 | 36 un |
| Arroz | 22 × 80 g + 3 × 50 g | 1.910 g |
| Farofa | 22 × 50 g + 3 × 30 g | 1.190 g |
| Vinagrete | 22 × 50 g + 3 × 30 g | 1.190 g |

### 7.2 Rateio (válido se a D4 mantiver pesos 1,0 / 0,7 / 0,5)
Custo total R$ 1.850,00 (185.000 centavos); 17 + 5 + 3 membros; 22 unidades.

| Perfil | Valor | Qtde | Subtotal |
|---|---|---|---|
| Adulto que bebe | 8.409 c | 17 | 142.953 c |
| Adulto que não bebe | 5.886 c | 5 | 29.430 c |
| Criança | 4.205 c | 3 | 12.615 c |
| **Total cobrado** | | | 184.998 c |
| **Resto para o caixa** | | | **2 c** |

Se a D4 mudar, refaça este teste antes de implementar.

### 7.3 Propriedades do rateio
- Soma bruta = `custo_total`.
- Soma líquida (com negativos) + resto = Σ custo dos itens `CAIXA`.
- Resto menor que o número de pagantes (em centavos).
- Gerar duas vezes com a mesma entrada não duplica cobranças nem movimentações de caixa.
- Correção depois de pagamento cria ajuste e nunca altera o que foi pago.

---

## 8. FASES DE IMPLEMENTAÇÃO

Esforço relativo: P / M / G. Antes de cada gate rode `npm test`, `npm run lint` e `npm run build`.

### Fase 0B — Spike de viabilidade (P)
Em branch descartável, provar:
1. Criar movimentação de caixa a partir do servidor com `idempotency_key`, e como reagir a mês fechado (D2).
2. Unicidade do E2EID entre `pagamentos` e `churrasco_cobrancas` (índice, tabela de códigos ou verificação dentro de RPC).
3. A limpeza de comprovantes cobrindo o prefixo do churrasco (D10).

**Entregável:** veredito "viável / inviável" e a mudança mínima em código existente.
### ⛔ GATE B

### Fase 1 — MVP (M)
Migrations, flag `churrasco_ativo`, eventos, confirmações com histórico, itens com atribuição por quantidade, perfis, T1 a T3 e item no menu.
- Dado 25 membros tentando assumir o mesmo item ao mesmo tempo, quando todos confirmam, então só a quantidade disponível é atribuída e o restante recebe erro claro.
- Dado que um membro muda de VOU para NAO_VOU, quando salva, então a mudança fica no histórico e no log.
- Dado um jogador comum, quando consulta a API, então não recebe `bebe_alcool`, `come_carne` nem dados de outro membro.
- Dado um grupo com a flag desligada, quando acessa `/churrasco`, então não vê o módulo.
### ⛔ GATE 1

### Fase 2 — Calculadora (M)
- Dado o cenário da seção 7.1, quando calcula, então os números batem exatamente (sem IA).
- Dado que os confirmados mudam mais de 10%, quando isso ocorre, então o ADM é avisado e nada é recalculado sozinho.
- Dado `qtd_final` editada à mão, quando recalcula, então só `qtd_sugerida` muda.
### ⛔ GATE 2

### Fase 3 — Rateio, cobrança e caixa (G, maior risco)
- Dado o cenário da seção 7.2, quando o ADM gera o rateio, então os totais e o resto batem.
- Dado um rateio `LIBERADO`, quando o membro envia comprovante válido, então a cobrança fica **paga** sem aprovação manual (como nos jogos).
- Dado um comprovante contestado pelo ADM, quando o membro envia outro, então a cobrança volta a poder ser paga.
- Dado o mês do caixa fechado, quando se tenta lançar a entrada, então o sistema bloqueia com aviso e não duplica nada ao reabrir.
- Dado o mesmo código E2EID já usado em um jogo, quando o usa no churrasco, então é recusado.
- O saldo do caixa dos jogos permanece igual (teste de regressão).
### ⛔ GATE 3

### Fase 4 — Sobras e ajuste (P)
- Dado pelo menos 3 eventos com sobras lançadas, quando recalcula, então o ajuste fica entre 0,8 e 1,2 e é determinístico.
- Dados de membro do evento passam pela retenção de 90 dias; agregados sem identificação permanecem.
- O Termo é atualizado com a nova categoria de dado.

---

## 9. PERMISSÕES E PRIVACIDADE

| Ação | Membro | FISCAL | ADM / Superadmin |
|---|---|---|---|
| Ver evento, itens, a própria cobrança | ✅ | ✅ | ✅ |
| Confirmar a própria presença, acompanhantes, assumir/liberar item | ✅ | ✅ | ✅ |
| Pagar a própria cobrança (comprovante) | ✅ | ✅ | ✅ |
| Criar/editar evento, catálogo e itens | — | ✅ | ✅ |
| Check-in (`compareceu`), lembretes, sorteio de itens, ver financeiro e logs do evento | — | ✅ | ✅ |
| Definir modelo de custo; lançar custo real; marcar item `CAIXA` | — | — | ✅ |
| Gerar e liberar rateio; contestar ou estornar cobrança; registrar reembolso | — | — | ✅ |
| Cancelar evento com cobranças; remover confirmação de outro membro | — | — | ✅ |

Regras:
- A autorização acontece **na rota**, nunca só na tela (o banco só aceita `service_role`).
- Flags ficam ocultas no servidor, como `estrelas`. O valor da cobrança de cada membro só é visível a ele, ao FISCAL (financeiro) e ao ADM.
- Agregados (ex.: "quantos não bebem") só aparecem com ≥ 3 pessoas.
- Comprovantes: bucket privado, URL assinada de 5 minutos, limpeza na quinta 00:00.
- Convite para acompanhantes: paga quem convida (padrão de convidados).

---

## 10. TESTES E QUALIDADE

- **Domínio (unit):** calculadora, rateio, rodízio, regras RN01–RN12.
- **Banco/RPC:** concorrência em "Eu levo" e em "gerar rateio"; idempotência de cobranças e movimentações.
- **Permissões:** um teste por rota para cada papel (membro, FISCAL, ADM, superadmin, outro grupo).
- **Regressão:** inscrição, pagamento Pix dos jogos, caixa, tick e sorteio continuam iguais.
- **E2E mínimo:** criar evento → confirmar → assumir item → calcular → ratear → pagar → lançar no caixa.

---

## 11. ROLLOUT

1. Backup do Supabase antes de aplicar as migrations (são aplicadas à mão, em ordem).
2. Flag `churrasco_ativo` desligada. Ligar só para o grupo piloto, num evento real pequeno.
3. Depois do piloto, o ADM confere o caixa linha a linha com o FISCAL.
4. Rollback: desligar a flag e executar o script de reversão das tabelas `churrasco_*` (um por migration). Movimentações já criadas no caixa ficam; o ADM as remove em mês aberto.

---

## 12. RELATÓRIO ESPERADO DO AGENTE (POR FASE)

```
## 1. O que foi feito (arquivos, migrations e commits)
## 2. Evidências (comandos e resultado dos testes)
## 3. Desvios do plano e motivo
## 4. Problemas encontrados (| # | Seção | Problema | 🔴🟡🟢 | Correção |)
## 5. Decisões pendentes (máx. 10, objetivas)
## 6. Próxima fase: escopo e esforço (P/M/G)
```

**Pare e pergunte quando:** o código real contradisser este plano; uma migration puder alterar dados existentes; D1 a D5 não estiverem respondidas; algum teste fixo não puder passar sem mudar uma regra; a mudança exigir alterar rotas de jogos, caixa ou pagamentos.

---

## 13. PROMPT INICIAL (colar no Antigravity)

```
Leia AGENTS.md, docs/PRD.md, docs/churrasco/PLANO_CHURRASCO_ANTIGRAVITY.md
e docs/churrasco/churras.md.
Execute SOMENTE a Fase 0 restante (seção 2): leitura, sem alterar nenhum arquivo do app.
Gere docs/churrasco/00-descoberta.md respondendo às 7 perguntas da seção 2 com
evidência (arquivo e linha). Liste D1 a D11 como perguntas objetivas e pare no Gate 0.
```

---
**Fim do documento.** Não inicie a implementação sem aprovação explícita em cada gate.
