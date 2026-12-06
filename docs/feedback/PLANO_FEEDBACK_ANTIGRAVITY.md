# PLANO DE VALIDAÇÃO E IMPLANTAÇÃO — Feedback dos jogadores (Peneira FC)
**Executor:** Antigravity (agente de código) | **Versão:** 1.0 | **Produto:** pt-BR
**Base:** `docs/PRD.md` v1.1 + migrations 0001–0017 + código lido (guards, caixa, tick, rotas da API, páginas Perfil e Início)

> Copie este arquivo para `docs/feedback/`. Não implemente nada antes dos gates ⛔.

---

## 0. REGRAS DE OPERAÇÃO

O app já roda com **jogadores reais no celular**. O recurso é novo e aditivo: não pode alterar o que já funciona.

1. O `docs/PRD.md` é a referência única. **Caso não esteja descrito nele nem aqui, não invente regra: pergunte.**
2. Antes de escrever código, leia o `AGENTS.md` e a documentação do Next em `node_modules/next/dist/docs/` (Next 16.4.6, `cacheComponents`). O bloco "Report Next.js feedback" do `AGENTS.md` é gerado pelo `next dev`, não faz parte deste plano e fica a critério do dono do projeto.
3. Trabalhe **por fases**. Ao fim de cada uma, gere o relatório (seção 11) e **pare no gate**.
4. A Fase 0 é **somente leitura**: o único que você cria são arquivos em `docs/feedback/`.
5. Não assuma. O que inferir vai marcado `[ASSUNÇÃO]`; o que confirmar vai com evidência (arquivo e linha).
6. Não altere regras de jogos, caixa, pagamentos, sorteio ou partidas. Edições em arquivos existentes se limitam às listadas na seção 7.
7. **Migration:** use a próxima numeração livre da pasta (existem números repetidos: 0009, 0010 e 0011; não repita). É aplicada **à mão pelo dono** no SQL Editor: idempotente (`if not exists`) e com cabeçalho `-- Etapa N: ...`. Não a aplique.
8. **Tabela nova:** `enable row level security`, sem políticas, acesso só pelo servidor (`getDb()`).
9. **Rotas:** `exigirSessao()` ou `exigirSuperadmin()`, Zod em `src/schemas`, `jsonOk`/`jsonErro(msg, status, codigo)`, `connection()` nos GET, `registrarLog` (antes/depois) nas alterações feitas pelo superadmin.
10. **Telas:** `page.tsx` fina com `Suspense` + componente `*Client` em `src/components`; mobile-first; só classes de cor já mapeadas no modo escuro de `globals.css` (ou adicione a sobrescrita); alvos de toque de pelo menos 44 px.
11. Lógica pura e validação com testes em `tests/unit/*.test.ts` (`npm test` usa `node --test`). `[ASSUNÇÃO]` os testes não resolvem o alias `@/`: confirme na Fase 0.
12. **Privacidade (LGPD):** não grave telefone nem a URL completa; não envie nada do relato a serviços externos.
13. Nenhum dado real em testes ou logs.

---

## 1. OBJETIVO

Dar ao jogador uma forma de **reportar erro, sugestão ou dúvida em 2 toques**, sem sair do app, e dar ao dono um histórico organizado.

Por que vale a pena:
- **Sem fricção:** no meio da pelada o jogador raramente explica no WhatsApp em qual tela estava.
- **Contexto automático:** o app anexa tela, grupo, aparelho e data, o que acelera reproduzir o erro.
- **Separa bug de sugestão:** o dono vê o que é erro real e o que é ideia de melhoria.

Fora de escopo (v1): anexo de print, aviso por push ao superadmin, resposta ao jogador dentro do app, botão flutuante, visão para ADM/FISCAL do grupo.

---

## 2. ESTADO ATUAL (já levantado)

| Fato | Evidência | Consequência |
|---|---|---|
| Rotas seguem um padrão: guard → Zod → banco (`getDb()`) → `registrarLog` → `jsonOk` | rotas da API | A nova API segue o mesmo molde |
| `exigirSuperadmin()` devolve o usuário da sessão; `is_superadmin` respeita o "modo jogador" do superadmin | `guards.ts`, `api/me/modo` | O painel só aparece no modo superadmin |
| RLS ativo e sem políticas em todas as tabelas; acesso só com `service_role` | migrations | A autorização vive só nas rotas |
| `logs` registra ações administrativas (antes/depois); não registra ações comuns do jogador | `0002`, PRD 12 | Logar só a alteração do superadmin, não o envio |
| A página Perfil já tem cards (Apelido e posição, Trocar senha, Termo) na coluna da direita | `app/(app)/perfil/page.tsx` | Ponto de entrada natural do relato |
| A página Início tem o link "Gerenciar grupos →" só para superadmin | `app/(app)/inicio/page.tsx` | Ponto de entrada do painel |
| A barra inferior tem Início, Lista, Partidas, Times e Mais (descrição do dono); o código do menu **não foi visto** | `AppNav` não lido | Fase 0 confirma onde fica o Perfil |
| O Termo e o PRD limitam retenção a 90 dias; o `tick` roda **por grupo** | `tick.ts`, `/termos` | Feedback pode ter `grupo_id` nulo: a limpeza precisa ser **global**, não por grupo |
| Telefone só aparece para ADM, FISCAL e superadmin | PRD 12.4 | O painel não precisa do telefone: exibe nome |

### Arquivos ainda **não** vistos (pendência da Fase 0)
`AppNav` e navegação, `src/components/uiTokens`, `PageContainer`, `AppLoader`, `src/server/logs.ts`, `src/server/auth/sessao.ts`, páginas existentes em `app/(app)/superadmin/`, `app/(publico)/termos/page.tsx`, `src/server/notificacoes.ts`, `app/error.tsx` (se existir), `tests/unit/`.

---

## 3. FASE 0 — DESCOBERTA RESTANTE (SOMENTE LEITURA)

Responda, com evidência (arquivo e linha):
1. Onde fica o Perfil na navegação ("Mais"?) e quantos toques levam até ele a partir de qualquer tela?
2. Existe `layout.tsx` ou guard em `app/(app)/superadmin/`? Como as páginas do superadmin protegem o acesso?
3. Quais são as exportações de `uiTokens` (`ICON_SIZE`, `ICON_STROKE`) e quais ícones do `lucide-react` instalado estão disponíveis (por exemplo `MessageSquare`)?
4. `registrarLog` aceita `grupoId` ausente ou nulo? Quais campos são obrigatórios?
5. Os testes unitários importam com `@/` ou com caminho relativo?
6. Onde cabe uma limpeza **global** de dados antigos (parte global do `/api/tick`, ou rota própria chamada pelo mesmo cron)? Como evitar que rode por grupo?
7. Existem telas de erro (`error.tsx`, `global-error.tsx`) onde um link "Algo deu errado?" faria sentido na v2?
8. Que classes de cor usadas nos mockups da seção 6 não têm sobrescrita no modo escuro?

**Entregável:** `docs/feedback/00-descoberta.md`.

### ⛔ GATE 0
Apresente o relatório e as decisões F1 a F8. **Pare.**

---

## 4. DECISÕES OBRIGATÓRIAS (GATE A)

Registre as respostas em `docs/feedback/01-decisoes.md`. A coluna "Recomendação" é só sugestão.

| ID | Decisão | Opções | Recomendação |
|---|---|---|---|
| F1 | Ponto de entrada | Card no Perfil / link no menu Mais / ambos / botão flutuante | **Card no Perfil** (e link no Mais, se a Fase 0 mostrar que o Perfil fica escondido). **Sem botão flutuante**: atrapalha o botão central de Partidas e os toques nas listas |
| F2 | Tipos | Erro, Sugestão, Dúvida | Os três |
| F3 | Anexo de print | Sem anexo / opcional | **Sem anexo na v1** (envio instantâneo) |
| F4 | Contexto automático | Lista da seção 6.3 | Aprovar a lista |
| F5 | Quem vê os relatos | Só superadmin / também ADM do grupo | **Só superadmin** na v1 |
| F6 | Status | Novo, Em análise, Resolvido + nota interna | Aprovar |
| F7 | Limite de envio | N por hora por usuário | **5 por hora** |
| F8 | Retenção | Guardar sempre / apagar resolvidos após 90 dias | **Apagar resolvidos após 90 dias** (alinhado ao PRD), com Termo atualizado |

### ⛔ GATE A
Sem F1, F3, F5 e F8 respondidas, não inicie a Fase 1.

---

## 5. MODELO DE DADOS (migration nova)

Tabela `feedbacks`:

| Campo | Tipo | Regra |
|---|---|---|
| `id` | uuid | chave primária, `gen_random_uuid()` |
| `usuario_id` | uuid | FK `usuarios`, `on delete set null` |
| `grupo_id` | uuid | FK `grupos`, `on delete set null`, **pode ser nulo** |
| `tipo` | text | `bug`, `sugestao` ou `duvida` |
| `mensagem` | text | de 5 a 1000 caracteres |
| `rota` | text | tela em que o jogador estava (só o caminho) |
| `rotas_recentes` | text[] | últimas telas visitadas, padrão `{}` |
| `user_agent` | text | gravado pelo **servidor**, máx. 300 caracteres |
| `viewport` | text | ex.: `390x844` |
| `pwa` | boolean | app instalado ou navegador |
| `status` | text | `novo` (padrão), `em_analise`, `resolvido` |
| `nota_interna` | text | até 1000 caracteres, nunca exibida ao jogador |
| `criado_em`, `atualizado_em` | timestamptz | padrão `now()` |

Índices: `(status, criado_em desc)` e `(usuario_id, criado_em desc)`. RLS ativo, sem políticas.

---

## 6. ESPECIFICAÇÃO FUNCIONAL

### 6.1 Jogador
- No Perfil, o card "Ajuda e sugestões" abre um modal (folha inferior no celular).
- O modal tem: tipo (3 botões), mensagem (obrigatória, de 5 a 1000 caracteres, com contador), Cancelar e Enviar.
- Estados: enviando, erro com mensagem clara, sucesso ("Recebemos! Obrigado por ajudar a melhorar o app.").
- Acessibilidade: foco no campo ao abrir, `Esc` fecha, `role="dialog"`, alvos de pelo menos 44 px, funciona no modo escuro.
- Sem conexão: mensagem de erro e a digitação **não é perdida**.

### 6.2 Superadmin (`/superadmin/feedbacks`)
- Lista dos 100 mais recentes com filtros por status e por tipo e a contagem de "novos".
- Cada relato mostra tipo, data, nome do jogador, grupo, mensagem e "detalhes técnicos" recolhidos.
- Troca de status em um toque; nota interna editável.
- Botão **Copiar para o Antigravity**, que gera um texto como: tipo e mensagem, tela (e telas anteriores), grupo e jogador, aparelho, tamanho de tela, app instalado e data.
- Acesso pelo link "Feedbacks →" no Início (só superadmin).

### 6.3 Contexto automático (F4)
| Dado | Quem grava | Observação |
|---|---|---|
| Tela atual | Navegador | Só o caminho, sem parâmetros |
| Últimas telas (até 5) | Navegador, via `sessionStorage` | Para saber de onde o jogador veio quando abre o relato pelo Perfil |
| Grupo | Servidor | Só vale se o jogador for membro ativo; com um único grupo, é preenchido sozinho |
| Aparelho (user-agent) | **Servidor** | Não depende do navegador |
| Tamanho da tela e app instalado | Navegador | Opcionais |
| Data e hora | Servidor | |
| **Nunca gravar** | | Telefone, URL completa, cookies |

Campos de contexto inválidos são **descartados**; a mensagem nunca se perde por causa deles.

### 6.4 API
| Rota | Acesso | Regras |
|---|---|---|
| `POST /api/feedback` | Usuário logado | Zod; limite de 5 por hora por usuário (429 `muitos_envios`); resolve o grupo no servidor; grava o user-agent; não loga |
| `GET /api/superadmin/feedbacks` | Superadmin | Filtros `status` e `tipo` validados; 100 mais recentes; contagem de novos; **sem telefone** |
| `PATCH /api/superadmin/feedbacks/[feedbackId]` | Superadmin | Valida o UUID (404 se inválido); altera status e/ou nota; `registrarLog` com antes/depois |

---

## 7. ARQUIVOS NOVOS E EDIÇÕES

**Novos:** migration (próximo número livre), `src/schemas/feedback.ts`, as 3 rotas acima, `src/components/RotaRastreador.tsx`, `src/components/FeedbackCard.tsx`, `src/components/FeedbacksSuperadminClient.tsx`, `app/(app)/superadmin/feedbacks/page.tsx`, `tests/unit/feedback-schema.test.ts`.

**Edições em arquivos existentes (e só estas):**
1. `app/(app)/layout.tsx`: montar `<RotaRastreador />` dentro de `<main>`, ao lado do `PullToRefresh`.
2. `app/(app)/perfil/page.tsx`: incluir `<FeedbackCard />` na coluna da direita.
3. `app/(app)/inicio/page.tsx`: link "Feedbacks →" para superadmin, ao lado de "Gerenciar grupos →".
4. `app/(publico)/termos/page.tsx`: frase nova na seção "Dados coletados" (e o prazo de retenção, se F8 = apagar).
5. `docs/PRD.md`: novas rotas, tabela e regras.

### Implementação de referência (opcional)
Existe um rascunho completo em `feedback_pack.zip`, feito **sem acesso ao código inteiro e sem compilar no projeto**. Se quiser usá-lo, extraia em `docs/feedback/referencia/` e trate como ponto de partida: leia, adapte ao que a Fase 0 mostrar e não aplique às cegas.

---

## 8. FASES DE IMPLEMENTAÇÃO

Esforço relativo: P / M. Antes de cada gate rode `npm test`, `npm run lint` e `npm run build`.

### Fase 1 — Envio pelo jogador (M)
Migration, schema com testes, `POST /api/feedback`, `RotaRastreador`, `FeedbackCard` no Perfil.
- Dado um jogador logado, quando envia um erro de 20 caracteres pelo Perfil, então o relato é gravado com tela, aparelho, grupo e data, e ele vê "Recebemos!".
- Dado uma mensagem com 3 caracteres, quando tenta enviar, então vê o aviso e nada é gravado.
- Dado o sexto envio na mesma hora, quando envia, então recebe a recusa clara (429).
- Dado um `grupoId` de um grupo do qual não faz parte, quando envia, então o grupo **não** é gravado.
- Dado um contexto inválido (tela com texto estranho), quando envia, então a mensagem é gravada sem ele.
- Dado quem não está logado, quando chama a API, então recebe 401.
### ⛔ GATE 1

### Fase 2 — Painel do superadmin (M)
`GET` e `PATCH`, página, link no Início, copiar.
- Dado um jogador comum, quando acessa `/superadmin/feedbacks` ou a API, então é levado ao `/inicio` ou recebe 403.
- Dado um relato novo, quando o superadmin muda para "Em análise", então o status é salvo e aparece em Gestão → Logs.
- Dado um relato, quando o superadmin toca em "Copiar para o Antigravity", então o texto gerado traz tela, grupo, aparelho e data.
- A resposta da API **nunca** contém telefone.
### ⛔ GATE 2

### Fase 3 — Retenção, Termo e PRD (P)
- Dado F8 = apagar, quando o job global roda, então apaga só relatos **resolvidos** há mais de 90 dias e roda uma vez (não por grupo).
- O Termo cita os feedbacks e o prazo.
- O PRD descreve rotas, tabela e regras.
### ⛔ GATE 3

### Fase 4 — Opcionais (só se pedir)
Aviso por push ao superadmin, visão para ADM do grupo, resposta ao jogador, link "Algo deu errado?" em telas de erro, anexo de print.

---

## 9. TESTES E QUALIDADE

- **Unitários (schema):** mensagem válida, curta, longa, tipo inválido, contexto inválido descartado, atualização sem campos.
- **Rotas:** um teste por papel (sem sessão, jogador, superadmin) em cada rota; limite de 5 por hora; grupo de terceiros ignorado.
- **Regressão:** inscrição, pagamento Pix, caixa, tick e sorteio continuam iguais.
- **Teste manual no celular:** enviar pelo Perfil; ver o relato no painel com a tela e o aparelho corretos; trocar status e nota; jogador comum bloqueado; modo escuro legível; teclado do celular não esconde o botão Enviar.

---

## 10. ROLLOUT

1. A migration só **cria** uma tabela: não altera nada existente. O dono a aplica no SQL Editor.
2. O recurso é aditivo (um card no Perfil); não usa feature flag.
3. Teste primeiro com o próprio dono, em um celular real, antes de avisar os jogadores.
4. Rollback: remover o card e as 3 edições; apagar a tabela (`drop table feedbacks`). Nada de jogos, caixa ou pagamentos é afetado.

---

## 11. RELATÓRIO ESPERADO DO AGENTE (POR FASE)

```
## 1. O que foi feito (arquivos e commits)
## 2. Evidências (comandos e resultado dos testes)
## 3. Desvios do plano e motivo
## 4. Problemas encontrados (| # | Seção | Problema | 🔴🟡🟢 | Correção |)
## 5. Decisões pendentes (máx. 10, objetivas)
## 6. Próxima fase: escopo e esforço (P/M)
```

**Pare e pergunte quando:** o código real contradisser este plano; a mudança exigir alterar jogos, caixa ou pagamentos; F1, F3, F5 ou F8 não estiverem respondidas; a limpeza global não couber no `tick` sem alterar o comportamento atual.

---

## 12. PROMPT INICIAL (colar no Antigravity)

```
Leia AGENTS.md, docs/PRD.md e docs/feedback/PLANO_FEEDBACK_ANTIGRAVITY.md.
Execute SOMENTE a Fase 0 (seção 3): leitura, sem alterar nenhum arquivo do app.
Gere docs/feedback/00-descoberta.md respondendo às 8 perguntas com evidência
(arquivo e linha). Liste F1 a F8 como perguntas objetivas e pare no Gate 0.
```

---
**Fim do documento.** Não inicie a implementação sem aprovação explícita em cada gate.
