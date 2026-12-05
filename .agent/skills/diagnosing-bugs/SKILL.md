---
name: diagnosing-bugs
description: >-
  Use this skill when the user asks to diagnose or debug a hard bug, intermittent failure,
  or performance regression, or reports something broken, throwing, failing, or slow.
---

# Diagnóstico Sistemático de Bugs (Futebol-App)

Disciplina estruturada para bugs difíceis e regressões de performance. Só pule uma fase se houver justificativa explícita.

Antes de explorar módulos, consulte `STATUS.md` e o código atual do workspace para usar a terminologia real do projeto e verificar se o comportamento reportado está em módulo `[CONCLUÍDO]`.

## Regra de Segurança: Redact

Ao mostrar comandos, respostas HTTP ou logs capturados, **nunca exponha segredos**. Substitua por `<REDACTED>` qualquer token, cookie de sessão, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, chave Pix sensível ou header `Authorization`.

## Fase 1: Construir um Loop de Feedback Rápido (RED)

**Esta é a etapa mais importante.** Antes de ler código para formular teorias, construa **1 comando rápido e determinístico** que acione o fluxo exato do bug e falhe (**RED**) reproduzindo o sintoma relatado pelo usuário.

Ordem de preferência no `Futebol-App`:
1. **Teste unitário/integração falhando** no *seam* adequado (`node --test tests/unit/<suite>.test.ts`).
2. **Requisição HTTP local (`Invoke-RestMethod` / `curl`)** contra `next dev` local com payload mínimo.
3. **Verificação de CLI/sintaxe** (ex.: `node --check bot/src/comandos.mjs` ou script isolado).
4. **Reprodução via subagente `browser`** para bugs de UI/DOM/rede no navegador.

Critérios obrigatórios do loop:
- **Red-capable:** falha especificamente pelo sintoma do bug (não apenas "deu erro qualquer").
- **Determinístico e rápido:** mesmo resultado a cada execução, em segundos.
- **Para bugs intermitentes / concorrência:** aumente a taxa de reprodução (ex.: disparar 10–50 chamadas paralelas) até reproduzir de forma confiável.

**Se não for possível construir o loop** (ex.: erro exclusivo de produção sem dados locais): pare e peça ao usuário os logs redigidos, payload de entrada ou acesso ao ambiente que reproduz o problema. Não chute hipóteses sem reprodução.

## Fase 2: Reproduzir e Minimizar

1. Execute o loop e confirme que ele falha exatamente com o sintoma descrito pelo usuário.
2. **Minimize o caso de reprodução:** remova entradas, parâmetros, etapas e chamadas acessórias uma a uma, reexecutando o loop após cada corte, até restar apenas o cenário mínimo indispensável para o erro aparecer.

## Fase 3: Gerar Hipóteses Ranqueadas e Falseáveis

Antes de testar qualquer teoria, formule **3 a 5 hipóteses ranqueadas** (evita ancoragem na primeira ideia).

Cada hipótese deve ser **falseável**, no formato:
> `"Se <X> for a causa, então <mudar Y> fará o erro desaparecer / <mudar Z> fará piorar."`

Apresente a lista ranqueada ao usuário antes de instrumentar (ele frequentemente sabe o que mudou recentemente e pode reordenar as hipóteses na hora).

## Fase 4: Instrumentar

- Teste **uma variável por vez**, sempre vinculada a uma hipótese da Fase 3.
- Prefira inspeção direcionada nas fronteiras entre camadas (`app/api/`, `src/server/`, `src/domain/`, SQL/RPC).
- Marque qualquer log temporário com um prefixo único, ex.: `[DEBUG-bug123]`, para garantir remoção total por busca ao final.
- **Ramo de performance:** não use logs soltos para lentidão — meça antes (`performance.now()`, tempo de query ou `EXPLAIN` no Postgres) e só otimize após medir o gargalo real.

## Fase 5: Teste de Regressão + Correção

1. Escreva o teste de regressão no *seam* correto **antes** de aplicar a correção (se não existir *seam* adequado, registre essa limitação estrutural explicitamente).
2. Confirme que o teste de regressão falha (**RED**).
3. Aplique a correção mínima necessária.
4. Confirme que o teste passa (**GREEN**) e reexecute o loop original completo da Fase 1 para validar que o sintoma sumiu.

## Fase 6: Limpeza e Verificação Final

Antes de declarar concluído, confira todos os itens:
- [ ] O loop original da Fase 1 não reproduz mais o bug.
- [ ] O teste de regressão passa.
- [ ] Toda instrumentação `[DEBUG-...]` e scripts temporários foram removidos (validar via busca no repositório).
- [ ] `npm test`, `npx tsc --noEmit` e `npm run lint` passam (e `node --check bot/src/comandos.mjs` se o bot foi tocado).
- [ ] `STATUS.md` atualizado com o que foi corrigido e em quais arquivos.
