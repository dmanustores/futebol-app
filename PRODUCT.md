# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Jogadores (membros):** organizam sua participação semanal no racha pelo celular (PWA), confirmam presença na lista, acompanham fila de suplentes, enviam comprovante Pix ou escolhem pagamento no local e consultam times, partidas ao vivo e ranking.
- **ADM e Fiscal:** gerenciam aprovações de cadastro, conferência financeira/Pix, presença pós-jogo, sorteio equilibrado de times, partidas ao vivo, configurações do grupo e Bot WhatsApp.
- **Superadmin:** administra múltiplos grupos, planos (`Free`, `Basic`, `Pro`), usuários e comunicados globais.

## Product Purpose

Organizar a lista semanal de futebol de grupos de WhatsApp (PWA mobile-first com suporte completo a desktop): inscrições, promoção automática de suplentes, pagamentos (Pix e no local), caixa mensal, sorteio equilibrado de times, controle de partidas ao vivo e avisos.

## Operating Mode

`operate` — aplicação operacional recorrente, usada semanalmente antes, durante e depois do jogo. Prioriza clareza de status, ações rápidas no polegar e zero conteúdo promocional ou decorativo.

## Navegação e Rotas Oficiais

Não criar menus, rotas ou seções fora das áreas abaixo sem solicitação explícita e atualização do `docs/PRD.md`:

- **Público:** `/login`, `/cadastro/[codigoConvite]`, `/termos`, `/trocar-senha`
- **App — Barra inferior mobile / Sidebar desktop:**
  - `/inicio` (Início)
  - `/lista` (Lista)
  - `/partidas` (Partidas — botão central elevado no mobile)
  - `/times` (Times)
  - Menu **Mais** (drawer mobile) / itens complementares: `/minha-inscricao`, `/ranking`, `/historico`, `/perfil`
- **Gestão (ADM / Fiscal):** `/gestao` (`/gestao/pendentes`, `/gestao/membros`, `/gestao/financeiro`, `/gestao/sorteio`, `/gestao/presenca`, `/gestao/configuracoes`, `/gestao/logs`)
- **Superadmin:** `/superadmin` (`/superadmin/grupos`, `/superadmin/usuarios`, `/superadmin/novidades`)

## Constraints & Guardrails

- **Fonte de verdade funcional:** `docs/PRD.md` e `STATUS.md`. Funcionalidades marcadas como `[CONCLUÍDO]` em `STATUS.md` não devem ser alteradas sem solicitação explícita.
- **Idioma e contexto:** português do Brasil (`pt-BR`), fuso horário `America/Sao_Paulo`.
- **Acessibilidade obrigatória:**
  - Pinch-to-zoom liberado (não usar `maximumScale: 1` no viewport).
  - Alvos de toque mobile `>= 44×44 px` (ou expansão via `.tap-target`).
  - Contraste WCAG AA (`>= 4.5:1` texto normal, `>= 3:1` texto grande e marcadores visuais nos modos claro e escuro).
  - Respeito a `prefers-reduced-motion` (`motion-reduce:animate-none` em spinners/pings).
- **Proibições:** nunca inventar métricas, depoimentos, gráficos decorativos, seções de marketing ou menus paralelos.
