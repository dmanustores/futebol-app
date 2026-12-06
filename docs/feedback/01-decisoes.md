# Gate A — Decisões Aprovadas (F1 a F8)

**Data:** 06/12/2026  
**Referência:** `docs/feedback/PLANO_FEEDBACK_ANTIGRAVITY.md` (seção 4) e `docs/feedback/00-descoberta.md`.

| ID | Tema | Decisão Aprovada | Observação de Implementação |
|---|---|---|---|
| **F1** | Ponto de entrada | **Ambos** (Card no Perfil + item no menu "Mais") | Sem botão flutuante. Card `FeedbackCard` na coluna direita de `app/(app)/perfil/page.tsx` e atalho no drawer "Mais" em `src/components/AppNav.tsx` (`/perfil#feedback` ou abertura direta). |
| **F2** | Tipos de relato | **Os três** (`bug`, `sugestao`, `duvida`) | Rótulos na UI: *Erro*, *Sugestão*, *Dúvida*. |
| **F3** | Anexo de print | **Não** (sem anexo na v1) | Envio instantâneo apenas de texto. |
| **F4** | Contexto automático | **Sim** (lista completa da seção 6.3) | Rota atual (sem query/params), até 5 rotas recentes (`sessionStorage`), grupo ativo (resolvido no servidor), `user-agent` (servidor, máx. 300 chars), `viewport`, `pwa` e data/hora. Nunca gravar telefone, URL completa ou cookies. |
| **F5** | Quem vê os relatos | **Só Superadmin** na v1 | Sem visão para ADM/FISCAL do grupo. Rota `app/superadmin/feedbacks/page.tsx` protegida por `app/superadmin/layout.tsx` e APIs por `exigirSuperadmin()`. |
| **F6** | Status e nota interna | **Sim** (`novo`, `em_analise`, `resolvido` + `nota_interna`) | `nota_interna` até 1000 caracteres, visível apenas ao Superadmin. Alterações geram `registrarLog` (antes/depois). |
| **F7** | Limite de envio | **3 envios por hora** por usuário | **Ajuste em relação à recomendação inicial (5/h):** retornar HTTP `429` com código `muitos_envios` ao atingir 3 envios nos últimos 60 minutos. |
| **F8** | Retenção e LGPD | **Apagar resolvidos após 90 dias** | Limpeza global em `executarTickTodosGrupos` (`src/server/tick.ts`), mantendo relatos `novo` e `em_analise`. Atualizar texto em `app/(publico)/termos/page.tsx`. |

---

## Impacto nos arquivos previstos (desvio de F1)
- Além dos arquivos listados na seção 7 do plano, será necessário incluir o atalho de feedback no menu **Mais** em `src/components/AppNav.tsx` (1 item extra em `itensMaisMobile` apontando para `/perfil?feedback=1` ou `/perfil#feedback` para abrir o modal automaticamente).
