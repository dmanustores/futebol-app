# Regras de Validação e Histórico

1. ANTES de sugerir qualquer correção, refatoração ou novo código, leia sempre o arquivo atual no workspace e o arquivo `STATUS.md` na raiz do projeto.
2. Nunca sugira alterações em bugs ou funcionalidades já marcados como [CONCLUÍDO] no `STATUS.md`.
3. Sempre que finalizar uma correção ou implementação com sucesso, atualize o `STATUS.md` registrando o que foi feito e em qual arquivo.
4. Nunca execute ações destrutivas (como `DROP`/`TRUNCATE`/`DELETE` sem `WHERE`, alteração de migrations já aplicadas, `git reset --hard`, `git push --force` ou exposição de `.env`) sem confirmação explícita, e ao mexer em fluxos críticos siga o roteiro de `.agent/skills/qa-seguranca/SKILL.md`.