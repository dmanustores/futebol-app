# Política de Segurança e Divulgação Responsável — Peneira FC

## Versões e Escopo

Esta política cobre a aplicação web/PWA **Peneira FC** (`app/`, `src/`), as migrations e políticas RLS (`supabase/migrations/`) e o micro-serviço de Bot WhatsApp (`bot/`).

## Como Reportar uma Vulnerabilidade

Caso identifique qualquer falha de segurança, exposição de dados, bypass de autorização ou comportamento anômalo em fluxos críticos (autenticação, Pix, sorteio ou bot):

- **Canal dedicado:** WhatsApp `(14) 99615-8430` (`https://wa.me/5514996158430`)
- **Não** publique detalhes da vulnerabilidade em issues públicas ou redes sociais antes da correção.
- Inclua na mensagem: passos mínimos para reprodução, impacto observado e endpoint/tela afetada.

## Prazos e Resposta a Incidentes

- **Confirmação de recebimento:** até 48 horas.
- **Triagem e contenção:** imediata em caso de risco ativo, seguindo o runbook em `.lgpd/incidents/log.md` e a Resolução CD/ANPD nº 15/2024 (comunicação em até 3 dias úteis, ou 6 dias úteis para ATPP elegível, quando aplicável).
- **Gestão de dependências:** execute periodicamente `npm audit --omit=dev` na raiz e em `bot/`, além de `npx tsc --noEmit`, `npx eslint app src tests` e `npm test` antes de qualquer deploy.
