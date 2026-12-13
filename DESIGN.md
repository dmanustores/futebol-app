---
name: Peneira FC
description: Sistema visual operacional PWA para organização semanal de rachas (modos claro e escuro)
colors:
  background: "#f2f4f8"
  foreground: "#0f172a"
  brand-navy: "#021849"
  brand-navy-elevated: "#0a2a6b"
  brand-primary: "#0066e6"
  brand-primary-hover: "#0052bd"
  surface-card: "#faf9f6"
  surface-subtle: "#eff1f4"
  surface-border: "#d5dbe6"
  text-muted: "#5a6270"
  dark-background: "#030a14"
  dark-foreground: "#f0f4f9"
  dark-surface-card: "#0c1d3a"
  dark-surface-nav: "#071633"
  dark-surface-border: "#1e3a6e"
  dark-text-muted: "#9fb3d1"
typography:
  heading:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  mono:
    fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  md: "0.5rem"
  lg: "0.75rem"
  xl: "1rem"
  full: "9999px"
spacing:
  xs: "0.25rem"
  sm: "0.5rem"
  md: "1rem"
  lg: "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.brand-primary}"
    textColor: "{colors.surface-card}"
    rounded: "{rounded.lg}"
    height: "44px"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "16px"
---

## Overview

Design system operacional mobile-first do **Peneira FC**, construído em Next.js 16 + Tailwind CSS v4 (`app/globals.css`). O visual combina cabeçalhos e navegação em azul-marinho profundo (`#021849`) com cartões em branco aquecido (`#faf9f6` sobre `#f2f4f8`), **uma única cor de destaque** — azul elétrico (`#0066e6`) — usada **apenas no botão principal de cada tela**, e suporte completo a modo escuro (`.dark` com fundo `#030a14` e cartões `#0c1d3a`).

**Sem preto puro (#000000) e sem branco puro (#ffffff)**: o "preto" virou `#0f172a` (azul-marinho quase preto) e o "branco" virou `#faf9f6` (branco aquecido).

## Colors

- **Identidade da marca:** `--brand-navy` (`#021849`), `--brand-navy-elevated` (`#0a2a6b`), `--brand-primary` (`#0066e6`), `--brand-primary-hover` (`#0052bd`).
- **Modo claro:** fundo `--background` (`#f2f4f8`), superfície `--surface-card` (`#faf9f6`), borda `--surface-border` (`#d5dbe6`), texto principal `--foreground` (`#0f172a`), texto secundário/placeholder `#5a6270`.
- **Modo escuro (`.dark`):** fundo `#030a14`, barra fixa/nav `#071633`, cartões `#0c1d3a`, bordas `#1e3a6e`, texto principal `#f0f4f9`, texto secundário `#9fb3d1`.
- **Semântica de status (apenas badges de status, não botões):**
  - Sucesso / Pago / Confirmado: `emerald-600` texto sobre `emerald-50/40` fundo (claro) / `emerald-400` texto sobre `emerald-950/30` (escuro).
  - Atenção / Pendente / Suplente: `amber-700` texto sobre `amber-50/40` fundo (claro) / `amber-400` texto sobre `amber-950/30` (escuro).
  - Erro / Crítico / Cancelado: `red-700` texto sobre `red-50/40` fundo (claro) / `red-400` texto sobre `red-950/30` (escuro).
- **Marcadores de cor de times (coletes):** todo marcador circular (`BolinhaCor` em `PartidasClient.tsx`) deve usar `ring-1 ring-black/15 dark:ring-white/35` para garantir visibilidade de times escuros (como Time Preto) sobre fundos escuros.

## Typography

- **Família principal (`--font-sans`):** `Inter` carregada via `next/font/google` em `app/layout.tsx` (fonte oficial do projeto; não substituir).
- **Família monoespaçada (`--font-mono`):** `Geist Mono` para códigos, placares e valores numéricos.
- **Inputs em mobile (`< 1024px`):** `font-size: max(1rem, 16px)` em `app/globals.css` para evitar zoom automático no iOS Safari sem bloquear pinch-to-zoom do usuário.

## Layout

- **Shell autenticado (`app/(app)/layout.tsx`):**
  - Mobile/tablet (`< 1024px`): cabeçalho fixo no topo (`h-14` + `safe-area-inset-top`), barra inferior fixa de 5 abas (`Início`, `Lista`, botão central elevado `Partidas`, `Times`, `Mais`) com extensão `after:h-28` para cobrir a safe-area iOS, e drawer "Mais" sobreposto (`role="dialog"`).
  - Desktop (`>= 1024px`): sidebar fixa à esquerda (`w-64`, `bg-[#021849]`) com seletor de grupo, seções `Dia de jogo` e `Administração`, alternador `Jogador`/`Superadmin` (quando aplicável), `ThemeToggle` e perfil/sair.
- **Overflow horizontal:** `overflow-x: clip` em `html` e `body` (`app/globals.css`). Nunca usar `100vw` ou `overflow-x: hidden` em containers que precisem de `sticky`.

## Elevation & Depth

- Cartões operacionais usam borda definida (`border border-[#d5dbe6]` / `dark:border-[#1e3a6e]`) com elevação sutil (`shadow-xs` ou `shadow-sm`).
- Apenas overlays/modais (`ConfirmDialog`, drawer `Mais`) e barras fixas usam sombras maiores (`shadow-2xl`, `shadow-[0_-4px_16px_...]`).

## Shapes

- Cartões principais e banners: `rounded-2xl` (`1rem`).
- Botões, inputs e itens de menu: `rounded-xl` (`0.75rem`) ou `rounded-lg` (`0.5rem`).
- Badges, pills ativos e avatares: `rounded-full`.

## Components

- **Ícones (`src/components/uiTokens.ts`):** biblioteca única `lucide-react` (`ICON_SIZE`, `ICON_STROKE`). SVGs decorativos levam `aria-hidden="true"`.
- **Alvos de toque mobile:** controles interativos devem ter altura/largura mínima de `44 px` (`h-11` / `min-h-11` / `w-11`) ou usar a classe utilitária `.tap-target` de `app/globals.css` para links e botões compactos (`MapaLinksIcones`, ações inline em `ListaJogoClient.tsx`).
- **Foco e teclado:** `:focus-visible` global com `outline: 2px solid var(--brand-primary)` no claro e `var(--brand-primary)` no escuro.
- **Transições e movimento:** usar `transition-colors` ou `transition-transform` (evitar `transition-all`) e proteger animações contínuas (`animate-spin`, `animate-ping`) com `motion-reduce:animate-none`.

## Mascot / Brand Mark (Regra 4)

- **Máximo 3 cores:** azul-marinho (`#021849`), azul elétrico (`#0066e6`), branco aquecido (`#faf9f6`).
- **Vetor chapado (flat):** sem gradientes, sombras ou efeitos 3D.
- **Contorno grosso:** stroke mínimo de `3px` escalável.
- Implementado como SVG inline em `src/components/BrandMark.tsx` (substitui `logo-peneira.png` e `icone-peneira-partidas.png`).

## Progress Numbers (Regra 5)

- Onde houver número de progresso/estatística: **número grande primeiro** (`text-2xl` a `text-4xl`, `font-black`, `font-mono`), **texto pequeno embaixo** (`text-xs`, `font-semibold`, `uppercase`, `tracking-wide`, cor `text-muted`).
- Exemplos: `SuaTemporadaInicioClient.tsx` (cards de rodadas/gols/assistências/vitórias), `RankingClient.tsx` (pódio e lista), `PerfilGrupoDadosClient.tsx` (carta do jogador).

## Do's and Don'ts

- **Do:** usar `PRODUCT.md` + `DESIGN.md` + `app/globals.css` como base para qualquer nova tela ou ajuste.
- **Do:** manter contraste `>= 4.5:1` em placeholders (ex.: `placeholder:text-[#5a6270]` sobre `#eff1f4`) e testar modos claro e escuro.
- **Do:** usar **apenas** `--brand-primary` (`#0066e6`) no botão principal de cada tela; demais botões usam `surface-card` com borda ou texto `foreground`.
- **Don't:** recolocar `maximumScale: 1` no viewport de `app/layout.tsx`.
- **Don't:** usar emojis nativos como ícones funcionais de interface ou criar menus fora da estrutura de `AppNav.tsx`.
- **Don't:** usar `brand-mint` (`#38c6ff`), `emerald-*`, `amber-*`, `red-*` em botões, cards de destaque, gradientes ou navegação — reservados apenas a badges de status semântico.
- **Don't:** usar branco puro (`#ffffff`) ou preto puro (`#000000` / `#1a1a2e`) — usar `surface-card`/`foreground` e `dark-surface-card`/`dark-foreground`.

## Payment Screen Theme (Regra 2)

- **Tela de pagamento (`MinhaInscricaoClient.tsx`):** tema distinto do resto do app.
  - Fundo: `--payment-bg` (`#fefcf8` claro / `#0a1420` escuro) — tom creme/âmbar muito sutil.
  - Botão principal: `--brand-primary` (`#0066e6`) mantido.
  - Cards: `surface-card` com borda `surface-border` (igual ao resto), mas header do jogo usa gradiente **âmbar-suave** (`from-amber-600 via-amber-700 to-amber-800`) em vez do azul-marinho.
  - Inputs e área de comprovante: fundo `surface-subtle` (`#eff1f4` / `#071633`).
  - Textos de ajuda/orientação: `text-muted` (sem cor de marca).