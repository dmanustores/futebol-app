---
name: code-review
description: >-
  Use this skill when the user asks to review code, review changes, review a branch/PR/WIP,
  or "review since <ref>" along two independent axes: Standards and Spec.
---

# Code Review em Dois Eixos (Futebol-App)

Revisa as alterações desde um ponto de referência (`<ref>`) ou do working tree em **dois eixos separados e independentes**, para que um eixo nunca mascare o outro:

- **Standards:** o código segue os padrões documentados do repositório, regras de segurança/concorrência e boas práticas estruturais?
- **Spec:** o código implementa fielmente o que a especificação / PRD / pedido original solicitou?

## Processo

### 1. Fixar o Ponto de Referência e Validar o Diff

1. Identifique o `<ref>` informado pelo usuário (commit SHA, branch como `main`, tag, `HEAD~1`, ou alterações locais não commitadas/WIP). Se não foi informado, pergunte qual é o ponto de referência.
2. Valide que a referência e o diff existem antes de disparar subagentes:
   - Para commit/branch/tag:
     - `git rev-parse <ref>`
     - `git log <ref>..HEAD --oneline`
     - `git diff --merge-base <ref>`
     - `git ls-files --others --exclude-standard`
   - Para alterações locais (WIP):
     - `git status --short`
     - `git diff` e `git diff --cached`
     - `git ls-files --others --exclude-standard`
3. Se a referência for inválida ou não houver alterações no diff, pare e informe o usuário.

### 2. Identificar a Fonte da Especificação (Eixo Spec)

Busque a especificação na seguinte ordem:
1. Arquivo ou caminho informado pelo usuário (ex.: `docs/PRD.md` ou outro doc em `docs/`).
2. Referências em mensagens de commit ou no contexto da tarefa atual.
3. Registro correspondente em `STATUS.md`.
4. Se não houver especificação formal, pule o subagente de **Spec** e registre `"Sem spec disponível"` no relatório final.

### 3. Identificar Padrões e Baseline de Code Smells (Eixo Standards)

Fontes obrigatórias do repositório:
- `AGENTS.md` (regras do Next.js e validação)
- `.agent/rules/validacao-projeto.md` e `STATUS.md` (proibido alterar itens `[CONCLUÍDO]` sem pedido; atualização do `STATUS.md` ao concluir)
- Regras técnicas do `Futebol-App`:
  - Isolamento `"server-only"` em `src/server/` e ausência de segredos em `NEXT_PUBLIC_*`
  - RLS e proteção contra duplicidade/race conditions (RPCs com `FOR UPDATE`, índices únicos parciais, chaves de idempotência)
  - Validação com Zod em `src/schemas/` e guards (`exigirSessao`, `exigirPermissaoGrupo`, `exigirSuperadmin`) em `app/api/`

**Baseline de Code Smells (Fowler):** além dos padrões do repo, avalie o diff contra os 12 *smells* abaixo. **Regra absoluta:** padrões documentados do repo sempre prevalecem sobre o baseline; *smells* são sempre *judgement calls* (heurísticas), nunca violações automáticas, e itens já cobrados por linter/typecheck devem ser ignorados:
- **Mysterious Name:** nome de função, variável ou tipo não revela o que faz.
- **Duplicated Code:** mesma lógica repetida em mais de um bloco/arquivo no diff.
- **Feature Envy:** função acessa mais dados de outro módulo/objeto do que dos próprios.
- **Data Clumps:** o mesmo conjunto de parâmetros/campos trafega junto repetidamente sem um tipo próprio.
- **Primitive Obsession:** string/número primitivo substituindo um conceito de domínio que merecia tipo próprio.
- **Repeated Switches:** mesmo `switch`/`if`-encadeado sobre o mesmo tipo repetido em vários pontos.
- **Shotgun Surgery:** uma mudança lógica exige edições espalhadas em muitos arquivos.
- **Divergent Change:** um arquivo editado por vários motivos sem relação entre si.
- **Speculative Generality:** abstrações, parâmetros ou hooks criados para necessidades futuras inexistentes.
- **Message Chains:** cadeias longas `a.b().c().d()` acoplando o chamador à navegação interna.
- **Middle Man:** função/wrapper que apenas repassa chamada adiante sem valor próprio.
- **Refused Bequest:** subclasse/implementação que ignora ou sobrescreve quase tudo o que herda.

### 4. Executar os Dois Eixos em Paralelo

Invoque **dois subagentes em paralelo** usando `invoke_subagent` com `TypeName: "research"` (um para **Standards** e outro para **Spec**), cada um em contexto limpo:

- **Subagente Standards:** envie os comandos de diff/arquivos novos, a lista de arquivos de padrões do repo e o baseline completo dos 12 *code smells*. Peça: por arquivo/trecho, (a) violações aos padrões documentados (citando arquivo e regra) e (b) eventuais *smells* observados (marcados explicitamente como *judgement call*, citando o trecho). Máximo de 400 palavras.
- **Subagente Spec:** envie os comandos de diff/arquivos novos e o caminho/conteúdo da spec. Peça: (a) requisitos pedidos que estão ausentes ou parciais, (b) comportamento adicionado fora do pedido (*scope creep*) e (c) implementações que divergem da regra da spec, citando a linha da spec. Máximo de 400 palavras.

### 5. Consolidar sem Misturar Eixos

Apresente os resultados exatamente sob os títulos `## Standards` e `## Spec`, sem fundir nem re-ranquear achados entre eixos (um diff pode passar em Standards e falhar em Spec, ou vice-versa). Feche com um resumo curto indicando o total de achados e o ponto mais crítico **dentro de cada eixo**.
