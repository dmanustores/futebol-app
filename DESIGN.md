---
name: Peneira FC
description: Sistema visual operacional PWA para organização semanal de rachas (modos claro e escuro)
colors:
  background: "#f4f7fc"
  foreground: "#1a1a2e"
  brand-navy: "#021849"
  brand-navy-elevated: "#0a2a6b"
  brand-primary: "#0066e6"
  brand-primary-hover: "#0052bd"
  brand-mint: "#38c6ff"
  surface-card: "#ffffff"
  surface-subtle: "#f8fafc"
  surface-border: "#e2e8f0"
  text-muted: "#5a6270"
  dark-background: "#040b18"
  dark-foreground: "#f1f5f9"
  dark-surface-card: "#0d1e3d"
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

Design system operacional mobile-first do **Peneira FC**, construído em Next.js 16 + Tailwind CSS v4 (`app/globals.css`). O visual combina cabeçalhos e navegação em azul-marinho profundo (`#021849`) com cartões claros de alto contraste (`#ffffff` sobre `#f4f7fc`), acentos em azul elétrico (`#0066e6`) e ciano (`#38c6ff`), e suporte completo a modo escuro (`.dark` com fundo `#040b18` e cartões `#0d1e3d`).

## Colors

- **Identidade da marca:** `--brand-navy` (`#021849`), `--brand-navy-elevated` (`#0a2a6b`), `--brand-primary` (`#0066e6`), `--brand-primary-hover` (`#0052bd`), `--brand-mint` (`#38c6ff`).
- **Modo claro:** fundo `--background` (`#f4f7fc`), superfície `--surface-card` (`#ffffff`), borda `--surface-border` (`#e2e8f0`), texto principal `--foreground` (`#1a1a2e`), texto secundário/placeholder `#5a6270`.
- **Modo escuro (`.dark`):** fundo `#040b18`, barra fixa/nav `#071633`, cartões `#0d1e3d`, bordas `#1e3a6e`, texto principal `#f1f5f9`, texto secundário `#9fb3d1`.
- **Semântica de status:**
  - Sucesso / Pago / Confirmado: `emerald-*` (claro) e fundo translúcido com texto `#6ee7b7` (escuro).
  - Atenção / Pendente / Suplente: `amber-*` (claro) e fundo translúcido com texto `#fde68a` (escuro).
  - Erro / Crítico / Cancelado: `red-*` (claro) e fundo translúcido com texto `#fecaca` (escuro).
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

- Cartões operacionais usam borda definida (`border border-[#e2e8f0]` / `dark:border-[#1e3a6e]`) com elevação sutil (`shadow-xs` ou `shadow-sm`).
- Apenas overlays/modais (`ConfirmDialog`, drawer `Mais`) e barras fixas usam sombras maiores (`shadow-2xl`, `shadow-[0_-4px_16px_...]`).

## Shapes

- Cartões principais e banners: `rounded-2xl` (`1rem`).
- Botões, inputs e itens de menu: `rounded-xl` (`0.75rem`) ou `rounded-lg` (`0.5rem`).
- Badges, pills ativos e avatares: `rounded-full`.

## Components

- **Ícones (`src/components/uiTokens.ts`):** biblioteca única `lucide-react` (`ICON_SIZE`, `ICON_STROKE`). SVGs decorativos levam `aria-hidden="true"`.
- **Alvos de toque mobile:** controles interativos devem ter altura/largura mínima de `44 px` (`h-11` / `min-h-11` / `w-11`) ou usar a classe utilitária `.tap-target` de `app/globals.css` para links e botões compactos (`MapaLinksIcones`, ações inline em `ListaJogoClient.tsx`).
- **Foco e teclado:** `:focus-visible` global com `outline: 2px solid var(--brand-primary)` no claro e `var(--brand-mint)` no escuro.
- **Transições e movimento:** usar `transition-colors` ou `transition-transform` (evitar `transition-all`) e proteger animações contínuas (`animate-spin`, `animate-ping`) com `motion-reduce:animate-none`.

## Do's and Don'ts

- **Do:** usar `PRODUCT.md` + `DESIGN.md` + `app/globals.css` como base para qualquer nova tela ou ajuste.
- **Do:** manter contraste `>= 4.5:1` em placeholders (ex.: `placeholder:text-[#5a6270]` sobre `#f8fafc`) e testar modos claro e escuro.
- **Don't:** recolocar `maximumScale: 1` no viewport de `app/layout.tsx`.
- **Don't:** usar emojis nativos como ícones funcionais de interface ou criar menus fora da estrutura de `AppNav.tsx`.
