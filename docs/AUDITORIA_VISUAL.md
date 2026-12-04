# Auditoria Visual e de Design System — Peneira FC (`futebol-app`)

**Data:** 2026-12-03  
**Escopo:** **Etapa 1 (Inventário)** e **Etapa 2 (Auditoria de Padrão)** — **nenhum arquivo de código-fonte foi alterado**.  
**Identidade auditada:** **Peneira FC** (tema claro padrão + tema escuro `.dark`, paleta marinho `#021849`, azul royal `#0066e6` e ciano `#38c6ff`, conforme implementado atualmente no projeto e alinhado com `docs/PRD.md`).

---

## 0. Cobertura Real por Plataforma e Navegador (Sem Suposições)

| Plataforma / Navegador | O que foi verificado | O que ficou como **NÃO VERIFICADO** e motivo |
|---|---|---|
| **Desktop Chrome/Chromium** (`1280×800`, `1440×900`, `1920×1080`, `2560×1440`) | **Verificado visualmente** em `20` rotas autenticadas (perfil **Superadmin** `Vinicius`, grupo **Barber Fut**, Modo Claro e Modo Escuro). | Rotas públicas/auth (`/`, `/login`, `/cadastro/[codigoConvite]`, `/trocar-senha`) e sessões isoladas de **Jogador**, **Fiscal** e **ADM** puros → **NÃO VERIFICADO visualmente** para não encerrar a sessão ativa nem alterar dados no banco (auditadas pelo código-fonte). |
| **Desktop Safari, Firefox e Edge** | **NÃO VERIFICADO** | Ferramenta de inspeção disponível usa apenas motor Chromium em Windows. Comportamento específico de renderização de `<select>`, `<input type="date/datetime-local">`, scrollbar e fontes nesses 3 navegadores precisa de teste manual. |
| **Tablet** (`768×1024` retrato e `1024×768` paisagem em Chromium) | **Verificado visualmente** em `9` rotas-chave (`/inicio`, `/lista`, `/partidas`, `/times`, `/gestao`, `/gestao/membros`, `/gestao/logs`, `/gestao/configuracoes`, `/perfil`). | Hardware físico iPadOS/Android e interação com teclado físico/virtual → **NÃO VERIFICADO**. |
| **Celular iOS** (`320×568` iPhone SE e `390×844` iPhone em Chromium) | **Verificado visualmente** em `390×844` (`20` rotas) e `320×568` (`9` rotas) + Modo Escuro. | Aparelho iOS físico (Safari / PWA standalone), comportamento real do **notch / Dynamic Island**, `env(safe-area-inset-*)`, **teclado virtual** sobre inputs/drawers, gesto nativo **swipe-back** e **VoiceOver** → **NÃO VERIFICADO** (auditado apenas CSS/HTML estático). |
| **Celular Android** (`412×915` em Chromium) | **Verificado visualmente** em `412×915` (`9` rotas) e `360×800` (em sessão anterior). | Aparelho Android físico (Chrome / Samsung Internet), navegação por **gestos vs 3 botões do sistema**, botão voltar de hardware em modais/drawers, teclado virtual e **TalkBack** → **NÃO VERIFICADO**. |
| **Fonte ampliada do sistema** (iOS Dynamic Type / Android Font Scale / Zoom 200%) | Auditado via código (`px` fixos vs `rem`). | Renderização real com fonte do SO ampliada → **NÃO VERIFICADO**. |

---

## ETAPA 1 — INVENTÁRIO COMPLETO

### 1.1 Todas as Telas, Páginas e Rotas (`24` `page.tsx` + `4` `layout.tsx`)

| Rota / Arquivo | Acesso / Perfil | Layouts aplicados | Verificada visualmente (Chrome emulado) |
|---|---|---|---|
| `app/layout.tsx` | Todos | Raiz (`Inter`, `Geist_Mono`, script tema) | Sim (indiretamente) |
| `app/page.tsx` (`/`) | Público (redirect) | `app/layout.tsx` | **NÃO VERIFICADO** (redireciona para `/inicio` ou `/login`) |
| `app/(publico)/login/page.tsx` (`/login`) | Público | `app/layout.tsx` | **NÃO VERIFICADO** (sessão ativa mantida; auditado no código) |
| `app/(publico)/cadastro/[codigoConvite]/page.tsx` | Público (convite) | `app/layout.tsx` | **NÃO VERIFICADO** (auditado no código) |
| `app/(publico)/termos/page.tsx` (`/termos`) | Público / Todos | `app/layout.tsx` | Sim (`390`, `1280`) |
| `app/trocar-senha/page.tsx` (`/trocar-senha`) | Autenticado | `app/layout.tsx` | **NÃO VERIFICADO** (auditado no código) |
| `app/(app)/layout.tsx` | Autenticado | `app/layout.tsx` | Sim (`320`, `390`, `412`, `768`, `1024`, `1280`, `1440`, `1920`, `2560`) |
| `app/(app)/inicio/page.tsx` (`/inicio`) | Todos autenticados | `(app)/layout.tsx` | Sim (`320`–`2560` + Dark Mode) |
| `app/(app)/lista/page.tsx` (`/lista`) | Todos autenticados | `(app)/layout.tsx` | Sim (`320`–`2560`) |
| `app/(app)/minha-inscricao/page.tsx` (`/minha-inscricao`) | Todos autenticados | `(app)/layout.tsx` | Sim (`390`, `1280`) |
| `app/(app)/times/page.tsx` (`/times`) | Todos autenticados | `(app)/layout.tsx` | Sim (`320`–`2560`) |
| `app/(app)/partidas/page.tsx` (`/partidas`) | Todos autenticados | `(app)/layout.tsx` | Sim (`320`–`2560` + Dark Mode) |
| `app/(app)/ranking/page.tsx` (`/ranking`) | Todos autenticados | `(app)/layout.tsx` | Sim (`390`, `1280`) |
| `app/(app)/historico/page.tsx` (`/historico`) | Todos autenticados | `(app)/layout.tsx` (redirect `/partidas?aba=historico`) | Sim (`390`, `1280` via redirect) |
| `app/(app)/perfil/page.tsx` (`/perfil`) | Todos autenticados | `(app)/layout.tsx` | Sim (`320`–`2560`) |
| `app/(app)/gestao/layout.tsx` | Fiscal, ADM, Superadmin | `(app)/layout.tsx` | Sim (`320`–`2560`) |
| `app/(app)/gestao/page.tsx` (`/gestao`) | Fiscal, ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`320`–`2560`) |
| `app/(app)/gestao/pendentes/page.tsx` | ADM, Superadmin *(Fiscal no código)* | `(app)/gestao/layout.tsx` | Sim (`390`, `1280`) |
| `app/(app)/gestao/membros/page.tsx` | Fiscal, ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`320`–`2560` + Dark Mode) |
| `app/(app)/gestao/sorteio/page.tsx` | Fiscal, ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`390`, `1280`) |
| `app/(app)/gestao/financeiro/page.tsx` | Fiscal, ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`390`, `1280`) |
| `app/(app)/gestao/presenca/page.tsx` | Fiscal, ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`390`, `1280`) |
| `app/(app)/gestao/logs/page.tsx` | Fiscal, ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`320`–`2560` + Dark Mode) |
| `app/(app)/gestao/configuracoes/page.tsx` | Fiscal (parcial), ADM, Superadmin | `(app)/gestao/layout.tsx` | Sim (`320`–`2560`) |
| `app/superadmin/layout.tsx` | Superadmin | `app/layout.tsx` | Sim (`390`, `1280`) |
| `app/superadmin/grupos/page.tsx` | Superadmin | `superadmin/layout.tsx` | Sim (`390`, `1280`) |
| `app/superadmin/usuarios/page.tsx` | Superadmin | `superadmin/layout.tsx` | Sim (`390`, `1280`) |
| `app/superadmin/novidades/page.tsx` | Superadmin | `superadmin/layout.tsx` | Sim (`390`, `1280`) |

---

### 1.2 Todos os Menus, Submenus, Drawers, Abas, Dropdowns e Modais

| Tipo | Onde aparece | Itens / Comportamento | Arquivo |
|---|---|---|---|
| **Topo fixo Mobile** | `< md` (até `767px`) em `(app)` e `superadmin` | Logo + `Peneira FC` + nome do grupo (ou `Seu racha organizado`), pill seletora de grupo (`≥2` grupos), sino pendentes (ADM/Fiscal), avatar para `/perfil`. | `AppNav.tsx:504-559` |
| **Menu Inferior Fixo Mobile** | `< md` (até `767px`) em `(app)` e `superadmin` | 5 itens fixos: `Início`, `Lista`, `Partidas` (FAB central elevado), `Times`, `Mais` (abre bottom sheet). | `AppNav.tsx:678-800` |
| **Bottom Sheet `"Mais opções"`** | Mobile ao tocar em `Mais` | `ThemeToggle`, `Modo de acesso` (`Jogador` / `Superadmin`), grade 2 colunas (`Minha inscrição`, `Ranking`, `Histórico`, `Gestão`, `Superadmin`, `Meu perfil`), botão `Sair da conta`. | `AppNav.tsx:561-675` |
| **Barra Lateral Desktop (Sidebar)** | `≥ md` (`768px+`) em `(app)` e `superadmin` | Largura fixa `256px` (`w-64`), grupos `Dia de jogo` (7 links), `Administração` (alerta pendentes + `Gestão do grupo` + `Superadmin`), `GrupoSeletorTopo`, `Modo de acesso`, `ThemeToggle`, rodapé perfil + sair. | `AppNav.tsx:300-500` |
| **Seletor de Grupo no Topo** | `AppNav` (`≥2` grupos) + `<select>` local em várias páginas | Mobile: pill abre bottom sheet (`Selecionar grupo`); Desktop: `<select>` na sidebar. Além disso, `/lista`, `/minha-inscricao`, `/times`, `/partidas`, `/ranking`, `/historico`, `/gestao/*` e `MuralAvisosClient` mantêm `<select>` redundante próprio no topo da página! | `GrupoSeletorTopo.tsx`, `ListaJogoClient.tsx`, etc. |
| **Navegação Gestão** | `/gestao` e `/gestao/*` | Em `/gestao`: Hub com 7 cards (`Pendentes`, `Membros`, `Sorteio`, `Financeiro`, `Presença`, `Logs`, `Configurações`). Em `/gestao/*`: botão `← Voltar para Gestão` + pill da subtela atual + `GestaoVoltarRodape` dinâmico. | `app/(app)/gestao/page.tsx`, `GestaoTabs.tsx` |
| **Sub-abas internas** | `/partidas`, `/gestao/financeiro`, `/superadmin/*` | `/partidas`: `Hoje` / `Histórico`; `/gestao/financeiro`: `Caixa do Mês` / `Pagamentos do Jogo`; `/superadmin/*`: `Grupos` / `Usuários` / `Novidades`. | `PartidasClient.tsx`, `FinanceiroGestaoClient.tsx`, `SuperadminNav.tsx` |
| **Dropdowns (`<select>`)** | Formulários e filtros | Seletor de grupo (em 10 telas), estrelas (`1 ★`–`5 ★`), dia do jogo, formação de time, regra de empate, limite de convidados, times (`A`/`B`/`C`), coletes, membros (advertência), categorias do caixa, período. | Diversos |
| **Modais / Dialogs** | Sobreposição `fixed inset-0 z-50` | 1) Instalar App (`InstalarAppBanner`), 2) Lembrete Push (`NotificacoesPushCard`), 3) Novidade (`NovidadeModalClient`), 4) Aprovação rápida (`PendentesNotificacaoProvider`), 5) Mapa Leaflet (`MapaLocalizadorModal`), 6) Visualizar Comprovante (`FinanceiroGestaoClient`), 7) Registrar Gol/Assistência (`PartidasClient`), 8) Confirmar Encerrar Dia (`PartidasClient`), 9) Confirmar Reabrir Dia (`PartidasClient`). Além de **8 diálogos nativos** via `window.confirm`/`window.prompt`! | Diversos |

---

### 1.3 Todos os Componentes (`src/components/*.tsx` — 38 arquivos)

| # | Componente | Elementos presentes | Estados suportados no código |
|---|---|---|---|
| 1 | `AppLoader.tsx` | Spinner SVG animado + texto | Loading |
| 2 | `AppNav.tsx` | Sidebar, header, bottom nav, FAB central, drawer, switcher, botões, links, badge, `<img>` | Normal, ativo, hover (parcial), active/pressed (parcial), disabled (modo) |
| 3 | `BrasaoTime.tsx` | SVG de escudo colorido dinâmico | Normal |
| 4 | `CadastroForm.tsx` | Form, 5 inputs, `PasswordInput`, 2 botões de posição, 1 submit, link | Loading, erro (banner), sucesso (card), normal |
| 5 | `CaixaMensalClient.tsx` | 2 forms, seletor mês, 4 KPI cards, tabs entrada/saída, lista extrato, `window.confirm` | Loading (texto), vazio, erro/sucesso (via callback Toast), disabled |
| 6 | `CartaJogadorCard.tsx` | Card gradiente, `<img>` logo, 6 mini-cards stats, link WhatsApp, botão Copiar | Normal, copiado (2.2s) |
| 7 | `ConfiguracoesGrupoClient.tsx` | 3 forms (`GrupoDadosFields`, convidados, coletes), checkboxes, paleta rápida hex, lista coletes, `window.confirm` | Loading (texto), disabled, erro/sucesso (banners inline) |
| 8 | `FinanceiroGestaoClient.tsx` | 2 sub-abas, `<select>` grupo, 4 KPIs, lista comprovantes, modal imagem/PDF, `window.prompt` (contestar/estornar), `Toast` | Loading (texto), vazio, erro/sucesso (`Toast`), modal aberto |
| 9 | `GestaoTabs.tsx` | Botões/links de voltar topo e rodapé, badge pendentes, ícones | Normal, hover, active (rodapé) |
| 10 | `GrupoDadosFields.tsx` | Inputs texto/time/number/url, selects, link externo mapa, botão abrir mapa | Normal, focus, disabled |
| 11 | `GrupoSeletorTopo.tsx` | Select (sidebar), pill + bottom sheet (mobile) | Normal, ativo, aberto |
| 12 | `HistoricoClient.tsx` | Select grupo, lista horizontal rodadas, tabela classificação, lista placares, artilharia, 3 cards times, listas | Loading (`AppLoader`), vazio, erro, opacidade ao trocar rodada |
| 13 | `InstalarAppBanner.tsx` | Card login / banner alerta app, botões instalar, modal dialog tutorial | Normal, instalando, modal aberto |
| 14 | `ListaJogoClient.tsx` | Card hero, mapa iframe, `✓ Vou`/`✕ Não vou`, 4 KPIs, listas titulares/suplentes/não pagos, form convidado, checkbox regra, `window.confirm`, `Toast` | Loading (`AppLoader`), vazio, processando, disabled, erro/sucesso (`Toast`) |
| 15 | `LogsGestaoClient.tsx` | Form filtro (texto + 2 `date`), tabela logs (`overflow-x-auto`) | Loading (texto), vazio |
| 16 | `MapaLocalizadorModal.tsx` | Modal, input busca, mapa Leaflet, botões Mapa/Satélite, checkbox, link mapa | Normal, buscando, erro busca, disabled |
| 17 | `MembrosGestaoClient.tsx` | Form inline editar nome, banner senha gerada, lista membros, select estrelas, botões papel/reset, `Toast` | Loading (texto), vazio, salvando, disabled, erro/sucesso (`Toast`) |
| 18 | `MinhaInscricaoClient.tsx` | Hero, badges status, troca pagamento (3 cards), form Pix (file, texto E2EID, datetime-local), `window.confirm`, `Toast` | Loading (`AppLoader`), vazio, analisando arquivo, enviando, erro/sucesso |
| 19 | `MuralAvisosClient.tsx` | Select grupo, lista últimos 10 avisos, link `WhatsApp ↗` | Loading (texto), vazio |
| 20 | `NativeSwitch.tsx` | `<button role="switch">` deslizante | Normal, checked, disabled, `focus-visible` |
| 21 | `NotificacoesPushCard.tsx` | Card status push, `NativeSwitch`, modal lembrete, guia passo a passo, `Toast` | Carregando (oculto), inscrito/não, processando, erro/sucesso |
| 22 | `NovidadeModalClient.tsx` | Modal dialog comunicado + 2 botões | Normal, fechando/disabled |
| 23 | `PartidasClient.tsx` | Sub-abas, select grupo, placar ao vivo, cronômetro + barra progresso, botões som/voz/pausar/encerrar/gol, modal/drawer gol, modais encerrar/reabrir dia, tabela classificação, artilharia, `Toast` | Loading (`AppLoader`), vazio, pausada/andamento/esgotado, ouvindo voz, processando, erro/sucesso |
| 24 | `PasswordInput.tsx` | Input password/text + botão olho (`aria-label`) | Normal, visível, focus |
| 25 | `PendentesClient.tsx` | Hero convite (`Copiar`/`Renovar`), select grupo, lista pendentes (`Aprovar`/`Recusar`), banners inline | Loading (texto), vazio, processando, erro/sucesso |
| 26 | `PendentesNotificacaoProvider.tsx` | Modal aprovação rápida + banner insistente topo | Aberto/fechado, processando, erro/sucesso |
| 27 | `PosicaoPerfilClient.tsx` | Lista grupos, form inline apelido, botões `linha`/`goleiro`, `Toast` | Vazio, salvando, erro/sucesso (`Toast`) |
| 28 | `PresencaGestaoClient.tsx` | Lista titulares (`✓ Presente`/`✕ Falta`), lista advertências (`Revogar`), form advertência manual, `Toast` | Loading (texto), vazio, prazo encerrado (disabled), erro/sucesso |
| 29 | `PullToRefresh.tsx` | Pill flutuante topo mobile | Puxando, pronto, atualizando |
| 30 | `RankingClient.tsx` | Select grupo, 4 filtros, pódio Top 3, lista ranking, botão WhatsApp | Loading (`AppLoader`), vazio, erro |
| 31 | `SorteioGestaoClient.tsx` | Select grupo, barra ações, estrelas convidados, painel validação, justificativa, 3 cards times, lista titulares riscáveis, `Toast` | Loading (texto), vazio, processando, bloqueado, desatualizado |
| 32 | `SuperadminNav.tsx` | 3 links em abas (`Grupos`, `Usuários`, `Novidades`) | Normal, ativo, hover |
| 33 | `TermoPerfilCard.tsx` | Card LGPD, link `/termos`, badge aceito / botão aceitar, `Toast` | Normal, salvando, sucesso (`Toast`) — *sem feedback se falhar* |
| 34 | `ThemeToggle.tsx` | Card/bloco Aparência + `NativeSwitch` | Light (`false`), Dark (`true`) |
| 35 | `TimesClient.tsx` | Select grupo/rodada, botão copiar, 3 colunas de times, alerta desatualizado | Loading (`AppLoader`), vazio, copiado |
| 36 | `Toast.tsx` | Pill fixa 2.5s | Sucesso, erro |
| 37 | `TrocarSenhaForm.tsx` | 3 `PasswordInput`, botão salvar, alertas inline | Normal, enviando, erro, sucesso |
| 38 | `WhatsappBotConfigCard.tsx` | Status badge, card QR Code (`<img>`), checkboxes, select grupo WA, 5 textareas, botões status/QR/testar/desconectar | Carregando, aguardando QR, conectado, desconectado, erro/sucesso |

---

### 1.4 Matriz de Ações / Cliques × Estados Observados

| Grupo de Ações | Normal | Hover (Desktop) | Pressed / Active | Focus (Teclado) | Disabled | Loading | Erro | Sucesso | Vazio |
|---|---|---|---|---|---|---|---|---|---|
| **Navegação (`AppNav`, `GestaoTabs`, `SuperadminNav`)** | Sim | Parcial (faltam `cursor-pointer` explícitos no CSS) | Só em poucos links mobile (`active:scale`) | **Falha** (sem `focus-visible` consistente) | N/A | `AppLoader` só em layouts e 6 telas; texto seco em >15 telas | N/A | N/A | N/A |
| **Botões primários / secundários** | Sim | Sim na maioria (cor hover), mas `<button>` sem `cursor-pointer` | Só em poucos (`CartaJogadorCard`, `ListaJogoClient`, `PartidasClient` mobile) | **Falha** (`outline-none` ou foco padrão fraco; só `NativeSwitch` tem `focus-visible:ring-2`) | `disabled:opacity-50/60`, **mas 95% sem `disabled:cursor-not-allowed`** | Texto muda (`Salvando...`, `Enviando...`), sem spinner no botão | `Toast` em metade das telas; banner inline em outras | `Toast` (2.5s) ou banner inline | N/A |
| **Switches (`NativeSwitch`)** | Sim | Não | Não | Sim (`focus-visible:ring-2`) | Sim (`opacity-55` + `cursor-not-allowed`) | Texto `"Aguarde..."` no push | `Toast` | `Toast` | N/A |
| **Inputs / Selects / Textareas** | Sim | Não | N/A | Inconsistente (`focus:ring-2` só em alguns; outros só `focus:border`; vários com `outline-none` sem ring) | Sim (`disabled:bg-[#f1f5f9]`) | N/A | Borda vermelha só no campo código Pix; demais só banner geral | Borda verde só no código Pix | Placeholder presente |
| **Ações destrutivas / irreversíveis** | Sim | Sim | Não | Inconsistente | Sim | Texto no botão | `Toast` ou banner | `Toast` ou banner | N/A |

---

## ETAPA 2 — AUDITORIA DE PADRÃO (MULTIPLATAFORMA + DESKTOP)

### 2.1 Cores, Contraste e Modo Escuro
- **V-001 (Alta) — Resíduos da paleta verde antiga (`#007a38` / `#e8f4ee`) dentro do tema azul Peneira FC:**  
  `src/components/NovidadeModalClient.tsx:87`, `src/components/WhatsappBotConfigCard.tsx:221,270,353,364,472,527` e `app/superadmin/novidades/page.tsx:144,157,174,181` ainda usam `#007a38` / `#00612d` / `#e8f4ee` em botões primários, foco de inputs e alertas, quebrando a identidade azul `#0066e6`/`#021849` do restante do app.
- **V-002 (Alta) — Contrastes fracos no Modo Escuro (verificado no navegador):**  
  1. Em `/gestao/membros` (`MembrosGestaoClient.tsx:517,531`), `"Tornar Fiscal"` e `"Tornar ADM"` usam `text-[#5a6270]` (convertido para `#9fb3d1` no dark mode) na mesma linha de `"Resetar senha"` (`text-[#1a1a2e]` → `#f1f5f9`), fazendo os dois primeiros parecerem **desabilitados**.  
  2. Em `/partidas` (`PartidasClient.tsx:1610,1625,1647`), o botão `"Encerrar partidas do dia"` (`bg-red-50/70 text-red-700`) e a dica amarela perdem legibilidade sobre o cartão marinho no modo escuro; `"Enviar resultado no WhatsApp ↗"` fica com azul médio pouco contrastado.  
  3. No drawer `Mais` mobile em Dark Mode (`AppNav.tsx:597,668`), o segmento ativo `"Superadmin"` (`bg-[#021849]`) quase se funde com o fundo escuro da trilha (`#071636`), e `"Sair da conta"` (`text-red-700` sobre `bg-red-50`) fica apagado.
- **V-003 (Média) — Contraste abaixo de WCAG AA (4.5:1) no Modo Claro:**  
  `PartidasClient.tsx:795,1460,1691`, `NovidadeModalClient.tsx:67`, `app/superadmin/novidades/page.tsx:229` e `SorteioGestaoClient.tsx:710` usam `text-[#94a3b8]` ou `text-zinc-400` sobre `#ffffff` (~**2.5:1**, reprova WCAG AA para texto normal).
- **V-004 (Média) — Badges de status dependem apenas de cor + texto (sem ícone) e divergem do PRD 6.1:**  
  `ListaJogoClient.tsx:93-112,997,1277,1315` e `HistoricoClient.tsx:113-121,719` exibem `"Pix pendente"`, `"No local"`, `"Pago (Pix)"` e `"Não pago"` sem ícone e sem distinguir dinheiro vs cartão ou o motivo do `"Não pago"`, contrariando o PRD 6.1.
- **V-005 (Baixa) — Cores hardcoded de Times em `SorteioGestaoClient` ignoram coletes do grupo:**  
  `SorteioGestaoClient.tsx:316-320` usa `HEADER_TIME` fixo (`#021849`, `#0066e6`, `amber-600`) em vez de usar os nomes e cores de coletes cadastrados como já fazem `/times` e `/partidas`.

### 2.2 Tipografia e Fonte Ampliada do Sistema
- **V-006 (Alta) — Escala de fonte pequena e rígida em `px` (`217` ocorrências de `[...px]` + `729` de `< 16px`):**  
  Textos de corpo, labels, botões e células de tabela usam majoritariamente `text-xs` (`12px`), `text-[11px]` (`11px`) e `text-[10px]` (`10px`), dificultando leitura em celular sob luz solar e desktop. Além disso, tamanhos literais em `px` (como `text-[10px]`, `text-[11px]`, `font-size: 16px !important` em `globals.css:46`) **não escalam** quando o usuário aumenta a fonte do sistema (Dynamic Type iOS / Android Font Scale).

### 2.3 Espaçamento, Alvos de Toque (iOS 44pt / Android 48dp) e Ícones
- **V-007 (Alta) — Alvos de toque abaixo do mínimo iOS (44×44pt) e Android (48×48dp) (`333` ocorrências):**  
  Verificado no navegador em `390px`, `320px`, `412px` e `1280px`:  
  - Links inline de ação: `16px` de altura (`Editar`, `Editar nome`, `Copiar`, `Remover`, `Ler Termo...`, `Ver lista completa →`).  
  - Botões de linha/ação: `24px–34px` (`Copiar` em `/minha-inscricao`, `Remover` em `/lista`, `Tornar Fiscal`/`Tornar ADM`/`Resetar senha` em `/gestao/membros`, `✓ Presente`/`✕ Falta` em `/gestao/presenca`, `Voltar para Gestão` `34px`, `Filtrar` `32px`, `→ A/B/C` e `Tirar` em `/gestao/sorteio` `~24px`, atalhos de cor hex `24×24px` em `/gestao/configuracoes`).  
  - Abas e botões secundários: `36px–40px` (`Hoje`/`Histórico`, `Caixa`/`Pagamentos do Jogo`, categorias de `/ranking`, tabs de `/superadmin`, links da sidebar `40px`).
- **V-008 (Média) — Mistura de estilos de ícones (SVGs de traços distintos + emojis Unicode):**  
  `PartidasClient.tsx` (`👕`, `🎤`, `🏁`, `☀️`, `🔊`/`🔇`), `RankingClient.tsx` (`⚽`, `🎯`, `🏆`, `🔥`), `InstalarAppBanner.tsx` (`📲`), `NotificacoesPushCard.tsx` (`🔔`), `GrupoDadosFields.tsx` (`📍`) misturam emojis (que mudam de desenho/peso entre iOS, Android e Windows) com SVGs inline usando espessuras variadas (`strokeWidth` 1.7, 1.8, 2, 2.1, 2.2, 2.4, 2.5).

### 2.4 Responsividade por Plataforma (Fatos Medidos no Navegador)
- **V-009 (Alta) — Quebra estrutural em Tablet Retrato (`768×1024`) devido ao breakpoint `md:`:**  
  `AppNav.tsx:300` ativa a sidebar fixa de `256px` já em `md:` (`768px`), deixando apenas **`497px–512px`** úteis para `<main>`, enquanto classes `sm:` (`640px+`) dentro do conteúdo continuam ativas! Consequência medida no navegador:  
  - `/lista`: card `"TITULARES"` e `"27%"` colidem (`"TITULARES27%"`) na grade `sm:grid-cols-4`.  
  - `/partidas`: os dois `<select>` de times espremidos quebram `"Time Laranja"` e `"Time Verde"` em 2 linhas cada.  
  - `/gestao/configuracoes`: labels de 2 linhas (`"Formação de cada time..."`) desalinham verticalmente os inputs da mesma linha, `<select>` quebra em 2 linhas e URL do mapa trunca.  
  - `/gestao/logs`: tabela `820px` vaza `~387px` dentro do wrapper, cortando `AÇÃO` e escondendo `DETALHES`.
- **V-010 (Média) — Truncamentos em iPhone SE (`320×568`) e Android/iPhone (`390×844` / `412×915`):**  
  - Drawer `Mais` em `320px` e `390px`: os cards 2×2 cortam quase todos os títulos e subtítulos com reticências (`"Minha i..."`, `"Confirm..."`, `"Apelido, posiç..."`).  
  - `/perfil` em `320px`: dentro da `CartaJogadorCard`, `"MAgOO"` trunca para `"MAg..."` e `"Linha · Barber Fut"` para `"Linha · Bar..."`.  
  - `/minha-inscricao` em `390px`: chave Pix UUID trunca sem mostrar completa e `<input type="file">` nativo corta `"Nenhum a... escolhido"`.  
  - `/partidas` em `320px` e `390px`: chips de times truncam (`Time Am...`, `Time Ver...`, `Time Lar...`) e o `<select>` esquerdo quebra em 2 linhas (`Time / Laranja`).  
  - `/gestao/logs` em `320px`, `390px`, `412px` e `1024px`: tabela de `820px` exige scroll horizontal interno em todas essas larguras, escondendo `DETALHES`.
- **V-011 (Média) — Tablet Paisagem (`1024×768`): overflow vertical na Sidebar:**  
  Em `1024×768`, a sidebar fixa (`h-screen`) não comporta todos os links (`Dia de jogo` + `Administração` + `Modo de acesso` + `ThemeToggle` + Perfil) sem exibir barra de rolagem interna no menu lateral.
- **V-012 (Média) — Desktop (`1440px`, `1920px`) e Ultrawide (`2560×1440`): larguras máximas inconsistentes e vazios extremos:**  
  Cada tela define arbitrariamente um `max-w-*` diferente (`/perfil` e `/minha-inscricao`: `576px`; `/inicio`, `/lista`, `/partidas`, `/ranking`: `768px`; `/times`, `/superadmin`: `896px`; `/gestao*`: `1024px`), gerando saltos de largura ao navegar. Em `2560×1440`, `/perfil` ocupa só 25% da área útil (`864px` vazios de cada lado!) e `/inicio` deixa `66.7%` vazio; na sidebar (`1440px` de altura) sobra um vão enorme entre o menu e o rodapé.

### 2.5 Navegação, Feedback, Formulários, Mídia e Transições
- **V-013 (Média) — Navegação assimétrica entre Mobile e Desktop + seletores de grupo duplicados:**  
  - Mobile tem 5 abas (`Início`, `Lista`, `Partidas`, `Times`, `Mais` com 6 subitens); Desktop lista 9 links abertos + Perfil no rodapé, com ordem diferente (`Minha inscrição` e `Times` vs `Partidas`).  
  - Além do `GrupoSeletorTopo` global no topo/sidebar, **10 telas** mantêm um segundo `<select>` de grupo no cabeçalho da página (redundância visual quando o usuário tem `≥2` grupos).  
  - `/termos` no app autenticado não tem botão voltar nativo consistente quando aberto direto (link fixo `← Voltar ao aplicativo`).
- **V-014 (Alta) — Ações destrutivas com `window.confirm` e `window.prompt` nativos:**  
  `MinhaInscricaoClient.tsx:248`, `ListaJogoClient.tsx:272,328`, `ConfiguracoesGrupoClient.tsx:324`, `CaixaMensalClient.tsx:261,319`, `FinanceiroGestaoClient.tsx:154,184` e `app/superadmin/usuarios/page.tsx:103` interrompem o usuário com popups nativos do navegador (sem padrão de UI, sem ícone/cor destrutiva padronizada), enquanto apenas `PartidasClient.tsx:1780` usa modal próprio.
- **V-015 (Média) — Feedback inconsistente (`Toast` vs banners inline vs texto seco "Carregando..."):**  
  - Metade das telas usa `<Toast />` (`2500ms`, sem botão fechar); `PendentesClient`, `ConfiguracoesGrupoClient`, `WhatsappBotConfigCard` e `Superadmin` usam banners inline estáticos que empurram o layout.  
  - Mais de 15 componentes/rotas ainda exibem `<p>Carregando...</p>` em texto seco em vez de `<AppLoader />` ou skeleton.
- **V-016 (Média) — Formulários sem máscara de telefone e sem erros junto ao campo:**  
  `app/(publico)/login/page.tsx:78-88` e `CadastroForm.tsx:167-175` não aplicam máscara `(11) 99999-8888` ao digitar; erros de envio aparecem em um bloco único genérico em vez de junto ao campo inválido.
- **V-017 (Média) — Transições e animações sem padrão e sem `prefers-reduced-motion`:**  
  Durações variam sem critério (`transition` 150ms, `duration-200`, `duration-500`, `180ms`, `spin 2.6s`, `animate-ping` contínuo no sino), e `app/globals.css` não respeita `@media (prefers-reduced-motion: reduce)`.
- **V-018 (Baixa) — Imagens sem `onError` fallback:**  
  `AppNav.tsx:145`, `CartaJogadorCard.tsx:56`, `login/page.tsx:51`, `FinanceiroGestaoClient.tsx:469` (comprovante assinado) e `WhatsappBotConfigCard.tsx:329` (QR Code) não tratam falha de carregamento de imagem (`onError`).
- **V-019 (Baixa) — Formatação de data/hora verbosa e duplicação de helper de moeda:**  
  `formatarDataHoraFuso` (`src/domain/tempo.ts:107-120`) usa `weekday: "long"`, gerando strings longas que quebram em 320px/768px; moeda BRL tem helpers locais repetidos em 6 arquivos.

### 2.6 Critérios Específicos de Desktop (Mouse & Teclado) e Acessibilidade
- **V-020 (Alta) — Mouse: `154+` de `165` `<button>` e todos os `<select>` sem `cursor-pointer` / `disabled:cursor-not-allowed` explícitos:**  
  No Tailwind v4, `<button>` padrão tem `cursor: default` no preflight. Apenas **11 ocorrências** no código declaram `cursor-pointer` ou `disabled:cursor-not-allowed`. Em `<select>` e botões desabilitados no Desktop, o cursor não indica interatividade nem estado bloqueado, e não existem tooltips padronizados para ações com ícones/abreviações.
- **V-021 (Alta) — Teclado: foco invisível (`outline-none` sem `focus-visible`) e modais sem `Escape` / focus trap:**  
  Quase todos os inputs/selects usam `outline-none` (muitos sem `focus:ring-2`), botões quase nunca declaram `focus-visible:ring-2`, e modais/drawers customizados (exceto o modal de comprovante em `FinanceiroGestaoClient`) não fecham com `Escape` nem retêm o foco do `Tab` dentro do diálogo.
- **V-022 (Média) — Acessibilidade semântica (`htmlFor` e `aria-label` faltantes):**  
  `TrocarSenhaForm`, `CadastroForm`, `SuperadminNovidadesPage`, `PresencaGestaoClient`, `LogsGestaoClient`, `CaixaMensalClient` e `MinhaInscricaoClient` possuem `<label>` sem `htmlFor` ligado ao `id` do campo; botões simbólicos (`✕` em `InstalarAppBanner:446` e `MapaLocalizadorModal:371`) não têm `aria-label`.

---

## Bugs / Pontos Fora do Escopo Visual (Apenas Registro)

1. **`PendentesClient.tsx:47` e `gestao/layout.tsx:18-20` vs `PRD.md`:** permitem acesso de `papel_fiscal` à tela de Pendentes, mas pelo PRD (seção 3) apenas ADM e Superadmin aprovam cadastros.
2. **`MembrosGestaoClient.tsx` vs `PRD.md`:** exibe `"Editar nome"` de cadastro para ADM, mas PRD seção 3 restringe ADM a estrelas e papéis.
3. **`/historico` redirect para `/partidas?aba=historico`:** cria redundância entre a rota dedicada e a sub-aba interna.
4. **Cancelamentos em cadeia no cliente (`/partidas` e `/gestao/financeiro`):** trocas rápidas de rota abortam requisições `GET` em voo (`status 0`) antes da nova chamada (observado na rede do Chromium).

---

## Resumo Quantitativo da Auditoria

- **Inventariados:** `24` páginas + `4` layouts + `38` componentes + `9` modais + `8` diálogos nativos + `165` blocos `<button>`.
- **Verificação visual no navegador (Chromium):** `20/24` páginas em `390×844` e `1280×800`; `9` páginas-chave em `320×568`, `412×915`, `768×1024`, `1024×768`, `1440×900`, `1920×1080`, `2560×1440` + Dark Mode.
- **Achados catalogados (`V-001` a `V-022`):** **8 de severidade Alta**, **11 de severidade Média** e **3 de severidade Baixa** (`22` grupos de achados rastreados por arquivo/linha e plataforma).

---

## Etapa 3 — Execução da Padronização e Reteste Visual (Lotes 1 a 5)

### Lotes aplicados no código-fonte
- **Lote 1 (Tokens, Contraste e A11y global):** tokens [uiTokens.ts](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/components/uiTokens.ts), [useDialogA11y.ts](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/components/useDialogA11y.ts), [ConfirmDialog.tsx](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/components/ConfirmDialog.tsx) e [PageContainer.tsx](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/components/PageContainer.tsx); remoção de `font-size: 16px !important` em `app/globals.css`, cursor/focus-visible globais, `.tap-target`, `prefers-reduced-motion`, eliminação de tokens verdes legados (`#007a38`/`#e8f4ee`) e correção de contraste em Modo Escuro (`V-001`, `V-002`, `V-006`, `V-017`, `V-020`, `V-021`).
- **Lote 2 (Responsividade, Sidebar e Modais):** subida da sidebar desktop para `lg:` (`1024px`), compactação vertical em `1024×768`, adoção de `PageContainer` e 2 colunas em `1440px+` (`/inicio` e `/perfil`), substituição dos 8 `window.confirm`/`window.prompt` por `ConfirmDialog` e `useDialogA11y` em todos os modais/drawers (`V-009`, `V-011`, `V-012`, `V-014`, `V-021`).
- **Lote 3 (Ícones `lucide-react`, Alvos de Toque e `rem`):** substituição de emojis e SVGs manuais por `lucide-react` (`ICON_SIZE` / `ICON_STROKE = 2`), alvos mínimos `44px`/`48px` e conversão dos tamanhos literais `px` para `rem` (`V-006`, `V-007`, `V-008`).
- **Lote 4 (Médias e Baixas):** contraste claro (`V-003`), `StatusPagamentoBadge` (`V-004`), cores dinâmicas de coletes no sorteio (`V-005`), `AppLoader` unificado (`V-015`), máscara de telefone + erros junto ao campo (`V-016`), `onError` em imagens (`V-018`), helper [moeda.ts](file:///c:/Vinicius%20-%20Arquivos/Doc%20Vinicius/Projetos%20IA/Futebol-App/src/domain/moeda.ts) (`V-019`) e `htmlFor`/`id` em formulários (`V-022`).
- **Lote 5 (Reteste Visual ao Vivo + Ajustes Finais):** reteste em `320×568`, `390×844`, `412×915`, `768×1024`, `1024×768`, `1440×900`, `1920×1080`, `2560×1440` + Modo Escuro nas 9 rotas-chave (`0 px` overflow horizontal em todas as 72 combinações, `0` erros de console/HTTP) + verificação visual de `/`, `/login`, `/cadastro/[codigoConvite]` e `/trocar-senha` (sessão autenticada). Após o reteste, corrigidos o contraste do subtexto no banner de instalação em Modo Escuro (`InstalarAppBanner.tsx`) e a altura `min-h-11` (`44px`) em `Salvar configurações`, `Como instalar`, `Rodadas anteriores` e abas `Hoje`/`Histórico`.

### Matriz atualizada de NÃO VERIFICADO
- **Navegadores Desktop não-Chromium:** Safari (macOS), Firefox e Edge — **NÃO VERIFICADO** (ambiente Windows com Chromium).
- **Aparelhos físicos:** iPhone (iOS Safari/PWA, Dynamic Island/notch, `safe-area`, teclado virtual, VoiceOver) e Android físico (gestos vs 3 botões, Chrome/Samsung Internet, TalkBack) — **NÃO VERIFICADO**.
- **Fonte ampliada real do sistema operacional** (iOS Dynamic Type / Android Font Scale) — **NÃO VERIFICADO** em dispositivo físico.
- **Rotas `/` e `/trocar-senha` sem sessão autenticada em contexto anônimo isolado** — **NÃO VERIFICADO** no browser embutido porque a API de contexto não expõe `newContext()` isolado sem deslogar a sessão principal (a tela `/login` foi capturada sem sessão antes do login).
