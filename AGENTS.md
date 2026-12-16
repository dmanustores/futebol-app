<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# Idioma e Autonomia

- Responda sempre em português do Brasil (pt-BR), salvo quando o usuário pedir explicitamente outro idioma.
- Escreva explicações, resumos, planos de implementação e mensagens de orientação em português do Brasil, preservando nomes de comandos, caminhos de arquivos, identificadores de código e mensagens de erro no idioma original.
- Execute etapas simples e reversíveis dentro do projeto sem pedir confirmação a cada passo; peça confirmação antes de excluir dados, publicar conteúdo, enviar informações a serviços externos ou alterar algo fora do projeto.

# Regras de Validação, Histórico e Segurança

1. ANTES de sugerir qualquer correção, refatoração ou novo código, leia sempre o arquivo atual no workspace e o arquivo `STATUS.md` na raiz do projeto.
2. Nunca sugira alterações em bugs ou funcionalidades já marcados como `[CONCLUÍDO]` no `STATUS.md`.
3. Sempre que finalizar uma correção ou implementação com sucesso, atualize o `STATUS.md` registrando o que foi feito e em qual arquivo.
4. Nunca substitua os ícones oficiais do app (`/logo-peneira.png` no logo, `/icone-peneira-partidas.png` no botão central de Partidas e os ícones PWA/favicon) por SVGs genéricos (`BrandMark`, etc.); mantenha os arquivos oficiais em `public/` e valide com `npm test`.
5. Nunca execute ações destrutivas (como `DROP`/`TRUNCATE`/`DELETE` sem `WHERE`, alteração de migrations já aplicadas, `git reset --hard`, `git push --force` ou exposição de `.env`) sem confirmação explícita.
6. Ao mexer em fluxos críticos (lista, sorteio, Pix/financeiro, partidas, bot), leia e siga o roteiro de `.agent/skills/qa-seguranca/SKILL.md`.

# Skills do Projeto (`.agent/skills/`)

Quando a tarefa envolver algum destes temas, leia o respectivo `SKILL.md` antes de agir:

- `.agent/skills/qa-seguranca/SKILL.md` — QA no navegador, validação de fluxos críticos e guardrails de segurança.
- `.agent/skills/code-review/SKILL.md` — revisão de código, branches ou PRs.
- `.agent/skills/diagnosing-bugs/SKILL.md` — diagnóstico de bugs difíceis, falhas intermitentes ou regressões.
- `.agent/skills/tdd/SKILL.md` — desenvolvimento e correção guiados por testes.
- `.agent/skills/lgpd-audit/SKILL.md` — auditoria de privacidade e conformidade LGPD.
- `.agent/skills/security-audit/SKILL.md` — análise e auditoria de segurança.
- `.agent/skills/impeccable/SKILL.md` e `.agent/skills/hallmark/SKILL.md` — design, UI/UX e polimento visual.
