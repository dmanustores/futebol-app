---
name: qa-seguranca
description: >-
  Use this skill when performing QA in the browser, validating critical flows
  (lista, sorteio, Pix/financeiro, partidas, bot), checking security guardrails
  against destructive actions, or updating STATUS.md after validated changes.
---

# QA Sistemático e Travas de Segurança (Futebol-App)

Checklist enxuto inspirado em práticas de *guardrails* e QA pós-entrega para proteger o projeto contra ações destrutivas, validar fluxos críticos no navegador e manter o `STATUS.md` sempre atualizado.

## 1. Travas de Segurança Operacional (Obrigatório)

Antes de executar qualquer comando ou alteração sensível, valide:

- **Banco de Dados e Migrations (`supabase/migrations/`):**
  - Nunca execute `DROP`, `TRUNCATE`, `DELETE` sem `WHERE` ou `supabase db reset` sem confirmação explícita do usuário.
  - Nunca edite ou apague migrations já aplicadas; novas mudanças de schema exigem uma nova migration incremental.
- **Git e Arquivos:**
  - Nunca execute `git reset --hard`, `git push --force`, `git clean -fd` ou exclusão em massa de arquivos sem confirmação explícita.
  - Nunca leia, exponha ou commite segredos (`.env*`, chaves de serviço, tokens de sessão do WhatsApp).
- **Fronteira Server / Client e Autorização:**
  - Código privilegiado (`src/server/`, `SUPABASE_SERVICE_ROLE_KEY`) deve permanecer com `"server-only"` e nunca vazar para `NEXT_PUBLIC_*` ou Client Components.
  - Toda rota em `app/api/` deve validar entrada com Zod (`src/schemas/`) e aplicar o guard adequado (`exigirSessao`, `exigirPermissaoGrupo`, `exigirSuperadmin`).
  - Operações financeiras, de sorteio e de eventos de partida devem preservar atomicidade/idempotência (RPCs transacionais e chaves únicas no banco).

## 2. Roteiro de QA no Navegador (Fluxos Críticos)

Ao alterar telas ou fluxos críticos, execute QA prático (usando o subagente `browser` quando houver servidor local rodando) cobrindo:

1. **Lista e Inscrição (`/lista`, `/minha-inscricao`):** entrada/saída, escolha de forma de pagamento habilitada, convidados e promoção de suplentes.
2. **Sorteio e Times (`/gestao/sorteio`, `/times`):** geração automática/manual, respeito ao horário limite, aprovação por ADM/Fiscal e cores de coletes.
3. **Financeiro e Pix (`/gestao/financeiro`):** conferência de comprovante, pagamento no local, estorno/contestação e reflexo no caixa do mês.
4. **Partidas ao Vivo (`/partidas`):** bloqueio sem sorteio confirmado, placar, registro de gol/assistência e encerramento.
5. **Layout e Regressões Visuais:** testar em viewport mobile (`375px`) e desktop, conferir modo claro/escuro, inputs nativos (`select`, `time`, `date`) e ausência de erros no console/rede.

> **Regra de regressão:** qualquer bug real encontrado durante o QA deve virar um teste unitário em `tests/unit/` (quando aplicável ao domínio) antes de encerrar a tarefa.

## 3. Validação Técnica e Alimentação do `STATUS.md`

Antes de concluir qualquer entrega:

1. Rode as verificações aplicáveis (`npx tsc --noEmit`, `npm test`, `npx eslint app src tests`, `npm run build`).
2. Atualize o `STATUS.md` na raiz do projeto registrando:
   - O que foi feito ou corrigido (de forma objetiva);
   - Quais arquivos foram criados ou alterados;
   - O resultado real das validações executadas após a última edição.
