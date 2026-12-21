# Auditoria de Segurança Focada — Peneira FC (`Futebol-App`)

**Data:** 16/12/2026  
**Skill aplicada:** `cloudflare/security-audit-skill` (`.agent/skills/security-audit/`) — modo **auditoria focada** com 3 frentes de caça + **1 verificador independente** de segunda camada.  
**Escopo auditado:** Auth & Proxy (`proxy.ts`, `src/server/auth/*`, `app/api/auth/*`, `app/api/convites/*`, `src/lib/redirect-seguro.ts`), Pix/Upload/IA (`app/api/inscricoes/[inscricaoId]/comprovante/*`, `app/api/pagamentos/*`, `src/server/validar-comprovante-*`, `src/server/resumo-ia.ts`, `src/server/storage.ts`, `app/api/feedback/*`) e Multi-Grupo/Superadmin/Bot (`app/api/membros/*`, `advertencias/*`, `jogos/*`, `sorteios/*`, `partidas/*`, `grupos/*`, `superadmin/*`, `geo`, `tick`, `bot/src/*`).  
**Fora de escopo nesta rodada:** varredura exaustiva de todas as 57 unidades (ex.: páginas SSR de visualização pura, regras puras de sorteio sem entrada de API e dependências de terceiros via OSV).  
**Alterações em código nesta rodada:** nenhuma (somente leitura e diagnóstico).

---

## Resumo Executivo

* **Achados Confirmados (`confirmed`):** **18** (`0` Critical, **6 High**, **10 Medium**, **2 Low`)
* **Dependentes de Infraestrutura (`needs_validation`):** **2** (sem severidade atribuída, conforme metodologia)
* **Controles verificados e sólidos:** CSRF/CORS em `proxy.ts`, `ehModoJogadorSimulado`, `/api/tick` com SHA-256 + `timingSafeEqual`, assinaturas HMAC dos cookies OAuth e token de comprovante, isolamento de `inscricoes_adicionais_ids`, upload de prints de feedback (`REGEX_PRINT_PATH`) e magic bytes de arquivo.

---

## 1. Achados Confirmados (`confirmed`)

### Severidade High (6)

#### [H1] Bypass da validação de valor do Pix (inclusive até 21 vagas no Pix conjunto) quando `valor` é `null`
* **Onde:** [`src/server/validar-comprovante-ia.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/server/validar-comprovante-ia.ts#L191-L196), [`src/domain/pix.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/domain/pix.ts#L395-L407), [`app/api/inscricoes/[inscricaoId]/comprovante/analisar/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/inscricoes/[inscricaoId]/comprovante/analisar/route.ts#L277-L285), [`app/api/inscricoes/[inscricaoId]/comprovante/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/inscricoes/[inscricaoId]/comprovante/route.ts#L381-L483)
* **Atacante:** Jogador autenticado com inscrição ativa em `pix`.
* **Caminho de ataque:** `avaliarAnaliseComprovante` (`validar-comprovante-ia.ts:617`) só valida valor mínimo dentro de `if (analise.valor !== null)`. PDF sem prefixo literal `"R$"` (via `unpdf`), imagem sem valor legível ou `valor <= 0` (`normalizarRespostaIa` converte `<= 0` em `null`) aprovam a transação com `valor: null`, gerando token com `valor_comprovante: null` (que passa em `tokenVerificado?.valor_comprovante !== undefined`) e permitindo quitar de 1 a 21 vagas (Pix conjunto) sem alerta de valor em `montarAlertaAdmComprovante`.
* **Correção mínima:** Rejeitar (`valido: false`) em `avaliarAnaliseComprovante` e na validação de token em `comprovante/route.ts` sempre que `valor` for `null` ou `<= 0`.

#### [H2] Brute-force ilimitado de senha e enumeração de contas via `POST /api/auth/google/pendente`
* **Onde:** [`app/api/auth/google/pendente/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/google/pendente/route.ts#L55-L159)
* **Atacante:** Anônimo usando qualquer conta Google pessoal gratuita para obter o cookie `futebol_google_pendente`.
* **Caminho de ataque:** Diferente de `/api/auth/login`, `/api/auth/google/pendente` não chama `verificarRateLimitMemoria` por IP nem `verificarBloqueioLogin`/`registrarTentativaLogin` por telefone. Ao enviar `{ telefone }` (sem senha), revela se o número existe, se está bloqueado ou se aceita senha sem Google; ao enviar `{ telefone, senha }`, permite testar senhas indefinidamente sem acionar o bloqueio de 5 tentativas e assume a conta ao acertar.
* **Correção mínima:** Aplicar `verificarRateLimitMemoria` por IP e `verificarBloqueioLogin`/`registrarTentativaLogin` por telefone antes de `verificarSenha`.

#### [H3] ADM de um grupo pode alterar telefone de login e resetar a senha da conta global `usuarios` de membros que participam de outros grupos
* **Onde:** [`app/api/grupos/[grupoId]/membros/[membroId]/resetar-senha/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/grupos/[grupoId]/membros/[membroId]/resetar-senha/route.ts#L30-L64), [`app/api/membros/[membroId]/dados/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/membros/[membroId]/dados/route.ts#L63-L129), [`app/api/membros/[membroId]/nome/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/membros/[membroId]/nome/route.ts#L61-L77)
* **Atacante:** ADM do Grupo A contra usuário que é membro do Grupo A e também membro/ADM no Grupo B.
* **Caminho de ataque:** As rotas checam apenas permissão no Grupo A e se o alvo é Superadmin, alterando a tabela global `usuarios` (`telefone`, `nome`, `senha_hash`, revogando sessões globais e devolvendo `senhaTemporaria` em texto claro ao ADM do Grupo A), permitindo ao atacante logar na conta global da vítima e acessar o Grupo B.
* **Correção mínima:** Bloquear alteração de `usuarios.telefone`/`usuarios.nome` e reset de senha por ADM local sempre que `usuario_id` possuir outro vínculo em `membros` (`grupo_id != grupoAtual`), restringindo ao Superadmin ou recuperação autônoma do próprio usuário.

#### [H4] Escalação de privilégio cross-role em `PATCH /api/grupos/[grupoId]/config` (Fiscal alterando Pix/Bot/Dados)
* **Onde:** [`app/api/grupos/[grupoId]/config/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/grupos/[grupoId]/config/route.ts#L175-L191)
* **Atacante:** Fiscal com apenas uma permissão `cfg.*` (ex.: `cfg.partida`), sem `cfg.dados` ou `cfg.bot`.
* **Caminho de ataque:** A rota autoriza se o Fiscal tiver **pelo menos uma** das 4 permissões (`cfg.dados || cfg.lista || cfg.partida || cfg.bot`), mas persiste todos os campos do payload (`chave_pix`, `formas_pagamento_aceitas`, `nome`, `whatsapp_bot_ativo`, `whatsapp_grupo_jid`, etc.).
* **Correção mínima:** Só aceitar/atualizar campos de cada seção se `checarSecao("cfg.<secao>")` correspondente for verdadeira (ou rejeitar com `403` ao tentar modificar seção não autorizada).

#### [H5] Reutilização indefinida de comprovante sem E2EID (`codigo_transacao: null`) usando E2EIDs inventados
* **Onde:** [`src/server/validar-comprovante-ia.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/server/validar-comprovante-ia.ts#L474-L503), [`app/api/inscricoes/[inscricaoId]/comprovante/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/inscricoes/[inscricaoId]/comprovante/route.ts#L387-L405)
* **Atacante:** Jogador autenticado com inscrição ativa em `pix`.
* **Caminho de ataque:** Quando a IA/leitor retorna `codigo_transacao: null`, a conferência contra o `codigoInformado` do usuário é pulada (linhas 642 e 388) e `montarAlertaAdmComprovante` não gera `alerta_adm`. Não há deduplicação por `sha256` do arquivo em `pagamentos`. O jogador reenvia a mesma imagem sem E2EID informando um código `E...` sintético diferente a cada rodada.
* **Correção mínima:** Exigir `codigo_transacao && codigo_valido_e2e` extraído do comprovante para baixa automática sem alerta (ou bloquear baixa automática / gerar `alerta_adm` obrigatório e deduplicar por hash SHA-256 do arquivo).

*(Nota: além dos 5 High de Auth/Pix/Multi-Grupo acima, há 1 High de disponibilidade no Bot abaixo:)*

#### [H6] DoS pré-autenticação no servidor HTTP do Bot WhatsApp (`Host` malformado fora de `try/catch`)
* **Onde:** [`bot/src/index.mjs`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/bot/src/index.mjs#L134-L164)
* **Atacante:** Qualquer cliente HTTP sem autenticação alcançando a porta do bot.
* **Caminho de ataque:** `new URL(req.url || "/", \`http://${req.headers.host || "localhost"}\`)` executa **antes** de `autenticado(req)` e **fora** do `try/catch`. Um `Host` inválido (ex.: `invalid host!`) lança `TypeError: Invalid URL` em handler `async`, gerando `UnhandledPromiseRejection` que derruba o processo Node inteiro e desconecta todos os grupos.
* **Correção mínima:** Usar base fixa `"http://localhost"` no `new URL` e movê-lo para dentro de `try/catch` retornando `400`.

---

### Severidade Medium (10 — listados em 8 blocos abaixo, com C1, C5 e C8 agrupados em M8)

#### [M1] Google OAuth: vínculo automático por e-mail não verificado no cadastro + wildcard SQL `ILIKE`
* **Onde:** [`app/api/auth/cadastro/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/cadastro/route.ts#L111), [`app/api/auth/google/callback/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/google/callback/route.ts#L70-L88)
* **Problema:** `/cadastro` grava `email` sem verificar posse; depois `/google/callback` vincula automaticamente `google_id` usando `.ilike("email", usuarioGoogle.email)` (sem escapar `_`/`%`). Permite pre-hijacking com `codigoConvite` ou colisão via `_` em contas sem `google_id`.
* **Correção mínima:** Remover auto-linking silencioso por `email` (exigir senha+telefone em `/google/pendente` quando `google_id` ainda não estiver vinculado) e usar igualdade exata em `lower(email)`.

#### [M2] Reaproveitamento de conta `recusado` em `POST /api/auth/cadastro` mantém `google_id` e sessões antigas
* **Onde:** [`app/api/auth/cadastro/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/cadastro/route.ts#L81-L122), [`app/api/auth/google/pendente/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/google/pendente/route.ts#L235)
* **Problema:** Ao reaproveitar conta com vínculos apenas `recusado` (ou nenhum vínculo), redefine `nome`, `email` e `senha_hash` sem limpar `google_id` nem chamar `revogarSessoesUsuario`.
* **Correção mínima:** Limpar `google_id: null` e revogar todas as sessões ao redefinir a conta (ou bloquear reaproveitamento quando houver `google_id`).

#### [M3] Senha temporária expirada aceita em `/api/auth/google/pendente` e `/api/auth/cadastro`
* **Onde:** [`app/api/auth/google/pendente/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/google/pendente/route.ts#L90-L139), [`app/api/auth/cadastro/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/cadastro/route.ts#L67-L155)
* **Problema:** Ambos não validam `senha_temporaria_expira_em` (nem `cadastro` consulta/registra `login_tentativas`).
* **Correção mínima:** Reutilizar o mesmo helper de validação de senha, expiração de 24h e `login_tentativas` do `login/route.ts`.

#### [M4] Open Redirect pós-login via `\t` / `\n` / `\r` em `sanitizarDestinoPosLogin`
* **Onde:** [`src/lib/redirect-seguro.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/lib/redirect-seguro.ts#L4-L14)
* **Problema:** `"/\t/evil.com"` passa por `startsWith("/") && !startsWith("//")`, mas o parser WHATWG (`new URL(...)` e `window.location.assign`) remove `\t` e redireciona para `https://evil.com/`.
* **Correção mínima:** Rejeitar caracteres de controle (`[\u0000-\u001F\u007F]`) e validar via `new URL(limpo, "http://localhost")` checando `origin === "http://localhost"`.

#### [M5] Prompt injection em imagem/PDF de comprovante Pix (`role: "user"` sem `systemInstruction`)
* **Onde:** [`src/server/validar-comprovante-ia.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/server/validar-comprovante-ia.ts#L227-L300)
* **Problema:** `PROMPT_ANALISE_PIX` e a mídia do usuário vão juntos em `role: "user"`, e a saída da IA decide a baixa automática (`status_pagamento = "pago"`).
* **Correção mínima:** Mover instruções para `systemInstruction` (Gemini) / `role: "system"` (OpenAI-compat) e reforçar validações determinísticas no servidor (H1 + H5).

#### [M6] Path traversal intra-bucket via `..` em `comprovante_path`
* **Onde:** [`src/schemas/pagamentos.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/schemas/pagamentos.ts#L50-L54), [`app/api/inscricoes/[inscricaoId]/comprovante/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/inscricoes/[inscricaoId]/comprovante/route.ts#L262-L269)
* **Problema:** Valida apenas `startsWith(prefixo)` e extensão final; `..` normaliza dentro do bucket `comprovantes` via `service_role` e permite baixar/excluir objeto cujo caminho UUID seja conhecido.
* **Correção mínima:** Validar com regex UUID estrita (`^${prefixo}[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$`), proibindo `..` e `%`.

#### [M7] Envio de comprovante permitido em jogo `cancelado`/`encerrado` + condição de corrida em `estornar`
* **Onde:** [`app/api/inscricoes/[inscricaoId]/comprovante/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/inscricoes/[inscricaoId]/comprovante/route.ts#L47-L54), [`app/api/pagamentos/[pagamentoId]/estornar/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/pagamentos/[pagamentoId]/estornar/route.ts#L66-L91)
* **Problema:** Comprovantes não checam `jogos.status`; e `estornar/route.ts` não usa `.eq("estornado", false)` no `update`, permitindo gerar crédito duplicado em dois cliques/requisições concorrentes.
* **Correção mínima:** Exigir `jogo.status` em `["aberto", "fechado", "sorteado"]` e tornar o `update` de estorno atômico com `.eq("estornado", false).select("id").maybeSingle()`.

#### [M8] IDOR cross-group em `POST /api/sorteios/[sorteioId]/goleiros` + exposição de telefone em `GET /api/grupos/[grupoId]/membros` + bypass de trava de horário/grupo
* **Onde:**
  * [`app/api/sorteios/[sorteioId]/goleiros/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/sorteios/[sorteioId]/goleiros/route.ts#L57-L77): aceita `goleirosInscricaoIds` sem validar pertencimento ao `sorteio.jogo_id`, vazando apelidos em leituras de sorteio/partidas/histórico.
  * [`app/api/grupos/[grupoId]/membros/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/grupos/[grupoId]/membros/route.ts#L19-L57): expõe `usuario.nome` e `usuario.telefone` de todos os membros para qualquer jogador comum, sendo consumida no frontend apenas por telas de gestão.
  * [`app/api/jogos/[jogoId]/sorteios/automatico/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/jogos/[jogoId]/sorteios/automatico/route.ts#L76-L150) e [`app/api/membros/[membroId]/advertencias/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/membros/[membroId]/advertencias/route.ts#L33-L56): falta trava de `podeIniciarSorteioAutomatico` no POST e validação de `jogoId` pertencente ao `membro.grupo_id`.

*(Contagem exata da tabela na Seção 3: **6 High** [A2, B1, B4, C2, C4, C7], **10 Medium** [A1, A3, A4, A5, B2, B3, B5, C1, C5, C8] e **2 Low** [A6, C3] = **18 `confirmed`**.)*

---

### Severidade Low (2)

#### [L1] `DELETE /api/jogos/[jogoId]/partidas/encerrar-dia` aceita `Fiscal` em vez de exigir `ADM`
* **Onde:** [`app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/jogos/[jogoId]/partidas/encerrar-dia/route.ts#L215)
* **Problema:** Verifica `part.operar` (que Fiscal tem por padrão) em vez de `exigirPermissaoGrupo(jogo.grupo_id, "adm")`.

#### [L2] Trava de autoexclusão checa `is_superadmin` em vez de `is_superadmin_real`
* **Onde:** [`app/api/me/excluir-conta/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/me/excluir-conta/route.ts#L23)
* **Problema:** Se um Superadmin entrar no Modo Jogador e chamar `/api/me/excluir-conta`, consegue autoanonimizar a própria conta.

---

## 2. Itens `needs_validation` (Sem Severidade Atribuída)

1. **Rate-limit em memória serverless e leitura de `x-forwarded-for`** ([`src/server/auth/ip-rate-limit.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/server/auth/ip-rate-limit.ts#L7-L54), [`app/api/auth/trocar-senha/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/auth/trocar-senha/route.ts#L19-L24)):
   - Depende de como o proxy da Vercel/CDN sanitiza `x-forwarded-for` e da concorrência entre múltiplas instâncias serverless (em `trocar-senha`, convém indexar apenas por `usuarioId`, sem `:${ip}`).
2. **Fetch com `redirect: "follow"` e leitura sem limite de tamanho em links Google Maps** ([`app/api/geo/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/geo/route.ts#L114-L135), [`app/api/grupos/[grupoId]/config/route.ts`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/app/api/grupos/[grupoId]/config/route.ts#L52-L86), [`bot/src/comandos.mjs`](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/bot/src/comandos.mjs#L618-L673)):
   - O host inicial é estritamente validado contra 7 domínios Google, mas a explorabilidade de SSRF depende da existência de algum open redirect `30x` nesses domínios. Recomenda-se trocar preventivamente para `redirect: "manual"`, revalidar cada `Location` e limitar bytes lidos.

---

## 3. Mapa Completo dos Veredictos do Verificador Independente

| ID | Área | Veredicto | Severidade |
|---|---|---|---|
| A1 | Google OAuth auto-linking por e-mail / `ILIKE` | `confirmed` | `medium` |
| A2 | Brute-force & enumeração em `/api/auth/google/pendente` | `confirmed` | `high` |
| A3 | Reaproveitamento de conta `recusado` mantendo `google_id`/sessões | `confirmed` | `medium` |
| A4 | Senha temporária expirada aceita em `google/pendente` e `cadastro` | `confirmed` | `medium` |
| A5 | Open Redirect via `\t`/`\n`/`\r` em `sanitizarDestinoPosLogin` | `confirmed` | `medium` |
| A6 | `excluir-conta` checando `is_superadmin` em vez de `is_superadmin_real` | `confirmed` | `low` |
| A7 | `ip-rate-limit` em RAM e `x-forwarded-for` | `needs_validation` | `—` |
| B1 | Bypass de valor do Pix (1 a 21 vagas) quando `valor === null` | `confirmed` | `high` |
| B2 | Prompt injection em comprovante Pix (`role: "user"`) | `confirmed` | `medium` |
| B3 | Path traversal intra-bucket via `..` em `comprovante_path` | `confirmed` | `medium` |
| B4 | Reuso de comprovante sem E2EID com E2EID sintético | `confirmed` | `high` |
| B5 | Envio de Pix em jogo encerrado/cancelado + corrida em `estornar` | `confirmed` | `medium` |
| C1 | IDOR cross-group em `POST /api/sorteios/[sorteioId]/goleiros` | `confirmed` | `medium` |
| C2 | Escalação `Fiscal` → `ADM` em `PATCH /api/grupos/[grupoId]/config` | `confirmed` | `high` |
| C3 | Fiscal reabrindo dia em `DELETE .../encerrar-dia` | `confirmed` | `low` |
| C4 | ADM local alterando telefone/senha global de usuário multi-grupo | `confirmed` | `high` |
| C5 | Vazamento de telefone/nome civil em `GET /api/grupos/[grupoId]/membros` | `confirmed` | `medium` |
| C6 | SSRF via `redirect: "follow"` em links de mapa | `needs_validation` | `—` |
| C7 | DoS pré-auth em `bot/src/index.mjs` (`Host` malformado fora de `try`) | `confirmed` | `high` |
| C8 | Trava de horário em `sorteios/automatico` e `jogoId` em `advertencias` | `confirmed` | `medium` |

*(Total exato da tabela: 20 candidatos analisados = **18 `confirmed` (6 `high`, 10 `medium`, 2 `low`)** + **2 `needs_validation`** + **0 `rejected`**.)*

---

## 4. Remediações Aplicadas (16/12/2026)

Dos **18 achados confirmados**, **17** foram corrigidos diretamente nesta rodada (todos os **6 High**, **9 dos 10 Medium** e os **2 Low**):

* **Corrigidos (`[CONCLUÍDO]`):**
  * **High:** `A2` (`/api/auth/google/pendente` com rate-limit + bloqueio em `login_tentativas`), `B1` (`valor` nulo/<= 0 rejeitado na análise e no token), `B4` (`alerta_adm` quando E2EID ausente + bloqueio de Pix conjunto sem E2EID válido), `C2` (`PATCH /grupos/[grupoId]/config` com checagem granular por seção `cfg.dados`/`cfg.lista`/`cfg.partida`/`cfg.bot`), `C4` (bloqueio de alteração de `nome`/`telefone`/`resetar-senha` global por ADM local para usuários multi-grupo) e `C7` (parsing seguro de URL dentro de `try/catch` em `bot/src/index.mjs`).
  * **Medium:** `A1` (remoção do auto-linking por `.ilike("email", ...)` em `/api/auth/google/callback`), `A3` (limpeza de `google_id` e `revogarSessoesUsuario` ao reaproveitar conta `recusado`), `A4` (checagem de `senha_temporaria_expira_em` e `login_tentativas` em `google/pendente` e `cadastro`), `A5` (bloqueio de caracteres de controle `\t`/`\n`/`\r`/`\0` + parsing WHATWG em `sanitizarDestinoPosLogin`), `B2` (separação `system_instruction`/`role: "system"` em `validar-comprovante-ia.ts`), `B3` (bloqueio de `..`/`\\`/`%` e regex UUID estrita para `comprovante_path`), `B5` (trava de `jogo.status` nos fluxos de comprovante + update atômico `.eq("estornado", false)` em `estornar/route.ts`), `C1` (`POST /sorteios/[sorteioId]/goleiros` validando `jogo_id`, `situacao = "ativa"` e `tipo = "titular"`), `C5` (omissão de `nome`/`telefone` para jogador comum em `GET /grupos/[grupoId]/membros`) e `C8` (parte 2: validação de `jogoId` no mesmo `grupo_id` em `POST /membros/[membroId]/advertencias`).
  * **Low:** `A6` (`is_superadmin_real` em `/api/me/excluir-conta`) e `C3` (`exigirPermissaoGrupo(..., "adm")` em `DELETE .../encerrar-dia`).
* **Adiado intencionalmente (resolvido posteriormente em 20/12/2026):**
  * `C8` (parte 1 — trava de horário em `POST /api/jogos/[jogoId]/sorteios/automatico`): corrigido em 20/12/2026 validando `podeIniciarSorteioAutomatico` para não-superadmin.
  * `C6` (`needs_validation` — `redirect: "follow"` em links do Google Maps): endurecido preventivamente em 20/12/2026 com `src/lib/mapa-url.ts` (`redirect: "manual"`, revalidação de cada `Location` e limite de 512 KB) em `/api/geo`, `/api/grupos/[grupoId]/config` e `bot/src/comandos.mjs`.
