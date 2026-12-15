# LGPD Privacy Engineering Status

**Projeto:** Peneira FC (`Futebol-App`)  
**Cenário:** B — Legacy Retrofit (aplicativo já em operação, sem alteração de código na Fase 1)  
**Data da auditoria inicial:** 15/12/2026  
**Última atualização:** 15/12/2026  
**Enquadramento declarativo:** ATPP — Agente de Tratamento de Pequeno Porte (Res. CD/ANPD nº 2/2022), sujeito à confirmação pelo responsável quanto a faturamento anual, ausência de vínculo com grupo econômico acima do teto e ausência de tratamento de alto risco cumulativo.  
**Canal de Privacidade / Encarregado:** WhatsApp `(14) 99615-8430` — Controlador: `DmanuStores/Peneira-FC` (regime ATPP — Res. CD/ANPD nº 2/2022, Art. 11)

> **Aviso de escopo:** Esta documentação cobre **engenharia de privacidade no código-fonte, migrations, rotas e integrações versionadas**. Ela **não substitui revisão jurídica formal** nem comprova isoladamente conformidade organizacional (contratos/DPAs assinados, região real do projeto na nuvem, tier pago das chaves de IA ou processos humanos fora do código).

---

## Escopo verificado vs. fora do repositório

- **Verificado no código-fonte e operação (15/12/2026):**
  - Migrations SQL (`supabase/migrations/0001` a `0034`) e políticas RLS (`0027_seguranca_rls_e_rpc.sql`, etc.).
  - Rotas de autenticação, sessão, OAuth Google (`src/server/auth/`), cadastro, exclusão de conta (`app/api/me/excluir-conta/route.ts`), anonimização (`app/api/superadmin/usuarios/[usuarioId]/anonimizar/route.ts`), exportação DSAR (`app/api/me/exportar-dados/route.ts`), termo (`app/(publico)/termos/page.tsx`, `app/api/me/aceitar-termo/route.ts`).
  - Integrações externas em `src/server/env.ts`, `src/server/validar-comprovante-ia.ts`, `src/server/resumo-ia.ts`, `src/server/storage.ts`, `src/server/tick.ts`, `src/server/radar-erros.ts`, `app/api/feedback/route.ts`, `app/api/geo/route.ts` e `bot/`.
  - Cabeçalhos HTTP e CSP em `next.config.ts`.
  - **Confirmado pelo responsável em 15/12/2026:** Gemini API (projeto `Futebol-App`) migrada para **Paid Tier / Nível 1** (sem recarga automática e sem uso de inputs para treino) e **Groq** validado em *Data Controls* (sem retenção/treinamento).
- **Requer validação externa contínua (jurídico / provedores):**
  - Região física do serviço do Bot WhatsApp (ex.: Render) e arquivamento formal dos **DPAs** (Art. 39 LGPD) e Cláusulas-Padrão Contratuais (SCCs) com Supabase (`us-west-2`), Vercel, Render, Google e Groq (e OpenRouter caso venha a ser ativado).
  - Revisão jurídica formal caso o aplicativo passe a operar comercialmente em grande escala.

---

## Pipeline B — Legacy Retrofit

### Fase 1 — Auditoria e Governança (Risco Zero, sem edição de código)
- [x] **L0** — Setup `.lgpd/STATUS.md` e enquadramento inicial (ATPP — Res. 2/2022)
- [x] **L1** — Discovery reverso do código existente e levantamento de lacunas priorizadas (`.lgpd/gaps.md`)
- [x] **L2** — Mapeamento de dados pessoais, cookies, permissões e terceiros (`.lgpd/data-map.md`) + triagem ECA Digital
- [x] **L3** — Mapeamento de bases legais por atividade de tratamento (`.lgpd/ROPA.md`)
- [x] **L4** — Verificação de Encarregado / canal dedicado ATPP (pendente preenchimento de contato pelo responsável)
- [x] **L5** — Inventário de terceiros/operadores e transferências internacionais (`.lgpd/data-map.md`)
- [x] **L10** — Runbook preparatório de resposta a incidentes e log de 5 anos (`.lgpd/incidents/log.md`)
- [x] **L11** — Registro Simplificado de Operações de Tratamento — ROPA ATPP (`.lgpd/ROPA.md`)
- [x] **L14** — Consolidação de gaps e plano seguro para a Fase 2 (`.lgpd/gaps.md`)

### Fase 2 — Remediação Técnica Aditiva (`[CONCLUÍDO]` em 15/12/2026)
- [x] **L6** — Limpeza de `google_id`, `login_tentativas`, `pagador_comprovante` e `feedbacks`/prints na autoexclusão e anonimização (`mostrar_no_ranking = false`) + retenção global de `logs` (> 90d) e `erros_sistema` (> 180d) em `src/server/tick.ts`
- [x] **L9** — Endpoint DSAR `GET /api/me/exportar-dados` e botão **"Baixar meus dados (JSON)"** em `src/components/TermoPerfilCard.tsx`
- [x] **L13** — Atualização completa da página pública `/termos` (Arts. 9º e 18º LGPD, Controlador, Canal ATPP, IA, Google OAuth, Bot WhatsApp e transferência internacional) e versionamento de aceite (`supabase/migrations/0034_lgpd_termo_versao.sql`, `2026-12-v2`) com fallback automático

---

## Artefatos gerados em `.lgpd/`
- `.lgpd/STATUS.md` — Estado atual, escopo e progresso do pipeline (15/12/2026)
- `.lgpd/data-map.md` — Inventário de tabelas, Storage, cookies, permissões e terceiros (15/12/2026)
- `.lgpd/ROPA.md` — Registro Simplificado de Operações (ATPP), bases legais, alto risco e triagem ECA Digital (15/12/2026)
- `.lgpd/gaps.md` — Gaps priorizados (P0, P1, P2) e plano seguro de implementação para a Fase 2 (15/12/2026)
- `.lgpd/incidents/log.md` — Runbook de incidentes (Res. ANPD nº 15/2024) e registro de 5 anos (15/12/2026)

## Gaps abertos
Ver detalhamento completo em `.lgpd/gaps.md`.

## Próximo passo
1. Migration `supabase/migrations/0034_lgpd_termo_versao.sql` **aplicada e verificada** no projeto Supabase `Futebol-App` (`us-west-2`, 15/12/2026).
2. Confirmações operacionais de **Gemini Paid Tier (Nível 1)** e **Groq Data Controls** concluídas em 15/12/2026.
3. Realizar `git commit` e `git push` para publicar as alterações da Fase 2 na Vercel.
