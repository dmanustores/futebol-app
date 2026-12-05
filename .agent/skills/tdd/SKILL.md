---
name: tdd
description: >-
  Use this skill when the user wants to build new domain rules or features test-first,
  fix bugs by writing a failing test first, or mentions "TDD" or "red-green-refactor".
---

# Test-Driven Development (Futebol-App)

TDD é o ciclo **Red → Green**. Esta skill garante que o ciclo gere testes duráveis, legíveis e alinhados ao domínio do projeto. Consulte todas as regras abaixo antes e durante cada ciclo.

## Pré-requisito do Projeto

Antes de propor ou escrever qualquer teste:
1. Leia `STATUS.md` na raiz do projeto e, quando aplicável, `docs/PRD.md` (ou o doc da funcionalidade em `docs/`).
2. Respeite a regra de não sugerir alterações em funcionalidades já marcadas como `[CONCLUÍDO]` no `STATUS.md`, salvo pedido explícito.
3. Use a terminologia oficial do domínio nos nomes dos testes e contratos (`titular`, `suplente`, `rodada`, `sorteio`, `caixa_meses`, `convidado`, `advertencia`, `E2EID`).

## O que é um Bom Teste

- Testes verificam **comportamento através de interfaces públicas (*seams*)**, nunca detalhes internos de implementação.
- No `Futebol-App`, os principais *seams* ficam nas funções puras de `src/domain/` e nos validadores de `src/schemas/`, executados com `node --test tests/unit/<suite>.test.ts` e `npm test`.
- Um bom teste lê como especificação de negócio (ex.: `"suplente com pagamento no local fica confirmado imediatamente ao ser promovido"`) e sobrevive a refatorações internas sem quebrar.

## Acordo de Seams (Obrigatório Antes de Codar)

**Teste apenas em *seams* pré-acordados.** Antes de escrever o primeiro teste:
1. Liste a interface pública e os *seams* propostos (com 1 linha explicando **o que o teste captura** e **o que ele não captura**).
2. Quando o escopo estiver aberto ou envolver múltiplas camadas (`src/domain/`, `src/schemas/`, `app/api/`), confirme os *seams* com o usuário antes de escrever os testes.

## Anti-padrões Proibidos

- **Implementation-coupled (acoplado à implementação):** mockar colaboradores internos, testar helpers privados ou validar efeitos por canais paralelos internos que quebram quando a estrutura interna muda sem alterar o comportamento.
- **Tautological (tautológico):** recalcular o valor esperado no teste usando a mesma fórmula da implementação. Valores esperados devem vir de uma fonte independente: literais conhecidos, exemplos trabalhados manualmente ou regras explícitas de `docs/PRD.md`.
- **Horizontal slicing (fatiamento horizontal):** escrever todos os testes de uma vez antes de qualquer implementação. Trabalhe em **fatias verticais**: 1 teste falhando → 1 implementação mínima → repetir.

## Regras do Loop

1. **Red antes de Green:** escreva o teste falhando e execute `node --test tests/unit/<suite>.test.ts` para confirmar que falha pelo motivo certo.
2. **Uma fatia por vez:** um *seam*, um teste, a implementação mínima necessária para passar — sem código especulativo ou antecipação de requisitos futuros.
3. **Refatoração fora do loop:** não misture refatoração estrutural com o ciclo Red → Green; deixe a refatoração para a etapa de revisão (`code-review`).

## Verificação Final

1. Confirme **RED** antes da implementação na suíte alvo (`node --test tests/unit/<arquivo>.test.ts`).
2. Confirme **GREEN** após a implementação mínima na suíte alvo.
3. Ao concluir todas as fatias, execute `npm test` e `npx tsc --noEmit` (e atualize `STATUS.md` quando finalizar a entrega).
