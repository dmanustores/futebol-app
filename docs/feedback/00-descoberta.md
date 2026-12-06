# Fase 0 — Descoberta (Somente Leitura)

**Base:** `AGENTS.md`, `STATUS.md`, `docs/PRD.md`, `docs/feedback/PLANO_FEEDBACK_ANTIGRAVITY.md` e leitura direta do código-fonte.  
**Escopo:** Somente leitura; nenhum arquivo do aplicativo foi alterado.

---

## 1. Respostas às 8 perguntas da Fase 0 (com evidências)

### 1. Onde fica o Perfil na navegação ("Mais"?) e quantos toques levam até ele a partir de qualquer tela?
- **No celular/tablet (`< 1024px`):**
  - **1 toque direto pelo cabeçalho fixo:** no canto superior direito do `<header>`, há um botão circular (`h-11 w-11`, 44×44 px) com a inicial do usuário que aponta diretamente para `/perfil` (`src/components/AppNav.tsx`, linhas 500–507).
  - **2 toques pelo menu "Mais":** a barra inferior fixa tem 4 abas diretas (`Início`, `Lista`, `Partidas`, `Times` — `src/components/AppNav.tsx`, linhas 168–173) e o botão `Mais` (linhas 743–776). Ao abrir o drawer `Mais`, `Meu perfil` é o primeiro item de `itensMaisMobile` (linhas 175–181).
- **No computador (`>= 1024px`, `lg:`):**
  - **1 clique permanente:** link no rodapé da barra lateral esquerda apontando para `/perfil` (`src/components/AppNav.tsx`, linhas 434–452).

### 2. Existe `layout.tsx` ou guard em `app/(app)/superadmin/`? Como as páginas do superadmin protegem o acesso?
- **Divergência estrutural em relação ao plano:** a pasta de superadmin **não** está em `app/(app)/superadmin/`, e sim na raiz de `app/`: **`app/superadmin/`** (`app/superadmin/layout.tsx`, `page.tsx`, `grupos/page.tsx`, `usuarios/page.tsx`, `novidades/page.tsx`), conforme já documentado em `docs/PRD.md` (linha 604).
- **Proteção de acesso:** `app/superadmin/layout.tsx` (linhas 10–15 e 36–46) envolve todas as subpáginas em `<Suspense>` com `SuperadminShell`, que valida `obterSessao()` no servidor:
  - sem sessão → `redirect("/login")` (linha 12);
  - `senha_temporaria` → `redirect("/trocar-senha")` (linha 13);
  - `!sessao.usuario.is_superadmin` (respeitando o modo de visualização superadmin/jogador) → `redirect("/inicio")` (linha 14).
- **Impacto no plano:** a futura página deve ficar em `app/superadmin/feedbacks/page.tsx` (e não em `app/(app)/superadmin/feedbacks/page.tsx`), podendo também ser adicionada aos atalhos de `app/superadmin/page.tsx` (linhas 7–26) e `src/components/SuperadminNav.tsx` (linhas 8–12).

### 3. Quais são as exportações de `uiTokens` (`ICON_SIZE`, `ICON_STROKE`) e quais ícones do `lucide-react` instalado estão disponíveis (por exemplo `MessageSquare`)?
- **`src/components/uiTokens.ts`** exporta:
  - `ICON_SIZE = { sm: 16, md: 20, lg: 24 } as const` (linhas 1–5);
  - `ICON_STROKE = 2` (linha 7);
  - `BUTTON_BASE` (linhas 9–10);
  - `BUTTON_VARIANTS` com `primary`, `secondary`, `danger`, `dangerOutline` e `ghost` (linhas 12–23).
- **`lucide-react` (`^1.87.0` em `package.json`, linha 17):** verificado em runtime via Node que os ícones necessários estão disponíveis: `MessageSquare`, `MessageSquarePlus`, `Bug`, `Lightbulb`, `HelpCircle`, `Copy`, `Check`, `Send` e `X`.

### 4. `registrarLog` aceita `grupoId` ausente ou nulo? Quais campos são obrigatórios?
- **Sim.** Em `src/server/logs.ts`:
  - `grupoId?: string | null` é opcional/anulável (linha 5) e persistido como `grupo_id: dados.grupoId ?? null` (linha 20).
  - Os **únicos campos obrigatórios** na interface `NovoLog` são `acao: string` (linha 7) e `entidade: string` (linha 8). `grupoId`, `usuarioId`, `entidadeId`, `antes` e `depois` são todos opcionais/anuláveis (linhas 5–11 e 19–27).

### 5. Os testes unitários importam com `@/` ou com caminho relativo?
- **Caminho relativo com extensão `.ts` explícita.** O script `"test"` em `package.json` (linha 10) executa `node --test tests/unit/*.test.ts` diretamente sem resolver o alias `@/`.
- Evidências: `tests/unit/lembrete-vagas.test.ts` (linha 3: `from "../../src/domain/lembrete-vagas.ts"`) e `tests/unit/caixa.test.ts` (linha 8: `from "../../src/domain/caixa.ts"`).
- **Assunção do plano confirmada:** `tests/unit/feedback-schema.test.ts` deve importar via caminho relativo (`../../src/...`).

### 6. Onde cabe uma limpeza global de dados antigos (parte global do `/api/tick`, ou rota própria chamada pelo mesmo cron)? Como evitar que rode por grupo?
- **Cabe na parte global de `executarTickTodosGrupos` em `src/server/tick.ts` (linhas 419–437)**, antes do loop em lotes por grupo (linha 441).
- Esse padrão já é usado no código atual: `executarTickTodosGrupos` limpa registros globais antigos de `login_tentativas` (`> 7 dias`) nas linhas 429–436 uma única vez por chamada do `GET /api/tick` (`app/api/tick/route.ts`, linha 43), sem entrar em `executarTickGrupo`.
- Portanto, não precisa de nova rota no cron externo: basta executar o `delete` de `feedbacks` resolvidos há mais de 90 dias logo após/ao lado da limpeza de `login_tentativas` em `executarTickTodosGrupos`.

### 7. Existem telas de erro (`error.tsx`, `global-error.tsx`) onde um link "Algo deu errado?" faria sentido na v2?
- **Não existem.** A busca recursiva em `app/` por `*error*` não encontrou nenhum arquivo `error.tsx` ou `global-error.tsx`. Caso seja desejado na v2 (Fase 4), será necessário criá-los.

### 8. Que classes de cor usadas nos mockups da seção 6 não têm sobrescrita no modo escuro?
- Em `app/globals.css` (linhas 138–300):
  - **Já possuem sobrescrita no modo escuro:** superfícies `#f4f7fc`, `white`, `#f8fafc`, `zinc-50`, `#f1f5f9`, `zinc-100`, `#e2e8f0`, `#e8f4ff`; bordas `#f1f5f9`, `#e2e8f0`, `zinc-200`, `#cbd5e1`, `zinc-300`, `#bfdbfe`; textos `#1a1a2e`, `#021849`, `zinc-900/800/700/600/500`, `#334155`, `#475569`, `#5a6270`, `#0066e6`; e paletas semânticas `amber-*`, `emerald-*` (`bg-50/100`, `border-200/300`, `text-700/800`) e `red-*` (`bg-50/100`, `border-200/300`, `text-600/700/800`).
  - **Não possuem sobrescrita em `globals.css`:**
    - `blue-*`, `sky-*`, `indigo-*`, `purple-*`, `violet-*` (ex.: se usados para badges de `sugestao` ou `duvida`);
    - `slate-*` (o projeto usa `zinc-*` e hexadecimais como `#5a6270` e `#e2e8f0`);
    - variações não listadas de `emerald-*` (ex.: `bg-emerald-50/60`, `text-emerald-600`, `text-emerald-900`).
- **Recomendação:** usar apenas as classes já mapeadas em `globals.css` ou incluir `dark:...` explícito sempre que usar qualquer cor fora dessa lista.

---

## 2. Observações adicionais para as próximas fases
- **Próxima migration livre:** a pasta `supabase/migrations/` vai até `0018_creditos_cancelamento.sql`, portanto a próxima numeração livre é **`0019`** (ex.: `0019_feedbacks.sql`).
- **Ponto de entrada no Início:** `app/(app)/inicio/page.tsx` linhas 325–332 já exibe o link `Gerenciar grupos →` condicionado a `usuario.is_superadmin`.

---

## 3. Decisões Pendentes (F1 a F8 — Gate A)

Responda de forma objetiva para liberar a Fase 1:

1. **F1 — Ponto de entrada para o jogador:** O acesso ao envio de feedback será **somente** pelo card no Perfil (1 toque no avatar do topo ou 2 toques via "Mais"), ou também quer um link direto dentro do menu "Mais"? *(Sem botão flutuante.)*
2. **F2 — Tipos de relato:** Confirma os 3 tipos (`Erro` / `Sugestão` / `Dúvida`)?
3. **F3 — Anexo de print:** Confirma **sem anexo na v1** (envio instantâneo de texto)?
4. **F4 — Contexto automático:** Confirma a coleta automática de rota atual, até 5 rotas recentes (`sessionStorage`), grupo ativo, `user-agent` (servidor), `viewport`, `pwa` e data/hora (sem telefone e sem URL completa)?
5. **F5 — Quem vê os relatos:** Confirma visualização **restrita ao Superadmin** na v1 (sem visão para ADM/FISCAL do grupo)?
6. **F6 — Status e nota interna:** Confirma os status `Novo`, `Em análise` e `Resolvido` + campo de `nota_interna` visível apenas ao Superadmin?
7. **F7 — Limite de envio:** Confirma o limite de **5 relatos por hora por usuário** (HTTP 429 após exceder)?
8. **F8 — Retenção e LGPD:** Confirma **apagar automaticamente relatos resolvidos após 90 dias** (job global no `/api/tick`), mantendo os não resolvidos e atualizando o Termo em `/termos`?
