---
name: lgpd-audit
description: Auditoria técnica de privacidade e conformidade LGPD (Lei nº 13.709/2018), resoluções da ANPD (ATPP Res. 2/2022, Incidentes Res. 15/2024, Encarregado Res. 18/2024, Transferências Res. 19/2024 e 32/2026) e ECA Digital (Lei 15.211/2025) adaptada ao stack do Futebol-App (Next.js App Router, Supabase SQL/RLS/Storage, Bot WhatsApp Baileys e APIs de IA). Usar ao auditar dados pessoais, revisar novos fluxos/tabelas/APIs externas ou responder a incidentes de segurança.
---

# LGPD Audit — Futebol-App (Peneira FC)

Skill enxuta inspirada em `goul4rt/lgpd-skills`, adaptada para o stack real do **Peneira FC** (`Next.js 16 + Supabase Postgres/Storage + Bot WhatsApp Baileys + Gemini/Groq/OpenRouter`).

> **Escopo real:** esta skill realiza auditoria técnica de código, schemas SQL, rotas, cabeçalhos HTTP, retenção e integrações externas, mantendo artefatos versionáveis em `.lgpd/`. **Não substitui parecer jurídico formal** nem comprova controles externos ao código (DPAs assinados, região na nuvem, planos pagos das APIs).

---

## Princípios obrigatórios

1. **Fast-path para incidente ativo:** se o usuário relatar vazamento, acesso indevido ou exposição de chaves/dados, acione imediatamente a resposta emergencial (Res. CD/ANPD nº 15/2024):
   - Registrar timestamp de ciência (`T+0`) em `.lgpd/incidents/log.md`.
   - Priorizar contenção (rotação de segredos, revogação de `sessoes`, preservação de `logs` e `erros_sistema` antes de qualquer expurgo).
   - Triar notificabilidade cumulativa (Art. 5º Res. 15/2024) respeitando o prazo legal (**3 dias úteis** padrão; **6 dias úteis** para ATPP elegível).
2. **Distinção normativa rígida:** separe sempre **obrigação legal expressa** (LGPD / Resoluções ANPD) de **boa prática técnica recomendada**. Nunca invente artigos ou prazos.
3. **Zero alteração destrutiva sem aprovação:** em auditorias ou propostas de mudança no banco (`supabase/migrations/*`), auth (`src/server/auth/*`), pagamentos/Pix ou bot, documente os gaps em `.lgpd/gaps.md` antes de editar código de produção.
4. **Pausas em checkpoints sensíveis:** antes de publicar alterações em Política de Privacidade (`/termos`), ROPA/RIPD ou comunicados à ANPD/titulares, peça revisão e validação do responsável.

---

## Referência normativa essencial

- **LGPD (Lei nº 13.709/2018):**
  - **Arts. 6º e 7º / 11:** Princípios (finalidade, adequação, necessidade, transparência, segurança) e bases legais (consentimento, obrigação legal, execução de contrato, exercício regular de direitos, legítimo interesse + LIA Art. 10).
  - **Arts. 9º e 18 / 19:** Transparência obrigatória (7 elementos) e direitos do titular (confirmação, acesso, correção, anonimização/eliminação, portabilidade, informação sobre compartilhamento, revogação).
  - **Arts. 15–16:** Término do tratamento e eliminação, ressalvadas hipóteses legais com bloqueio de finalidade.
  - **Arts. 33–36 e 39:** Transferência internacional (Res. ANPD 32/2026 para UE/EEE; Res. 19/2024 SCCs para EUA/demais países) e responsabilidades do operador.
  - **Arts. 46 e 48:** Segurança, *privacy by design* e comunicação de incidentes.
- **ATPP (Res. CD/ANPD nº 2/2022):** pequeno porte sem alto risco cumulativo (Art. 4º) pode usar ROPA simplificado, dispensa Encarregado formal se mantiver **canal dedicado de comunicação visível** (Art. 11), e possui prazos dobrados em DSAR (15d simplificado / 30d completo) e incidentes (6 dias úteis).
- **ECA Digital (Lei nº 15.211/2025 + Decreto nº 12.880/2026):** avaliar se nova funcionalidade cria acesso provável de menores ou coleta etária/profiling.

---

## Checklist rápido de auditoria no `Futebol-App`

Sempre que surgir **nova tabela/migration**, **nova API externa** ou **novo campo de usuário**:

1. **Ler estado atual:** ler `.lgpd/STATUS.md`, `.lgpd/data-map.md`, `.lgpd/gaps.md` e `STATUS.md` na raiz.
2. **Banco e RLS (`supabase/migrations/*`):**
   - Toda nova tabela tem `enable row level security` sem políticas públicas indevidas?
   - RPCs `SECURITY DEFINER` restringem `execute` apenas a `service_role`?
   - Existe política/rotina de retenção e descarte no `src/server/tick.ts` ou `src/server/storage.ts`?
   - A nova coluna com dado pessoal é contemplada em `/api/me/excluir-conta`, `/api/superadmin/usuarios/[usuarioId]/anonimizar` e na exportação DSAR?
3. **APIs de IA e terceiros (`src/server/validar-comprovante-ia.ts`, `resumo-ia.ts`, etc.):**
   - Está enviando o **mínimo necessário** (minimização, sem CPF/telefone/nome quando desnecessário)?
   - O terceiro está documentado no `.lgpd/data-map.md` e em `/termos`?
4. **Logs, Radar de Erros e Bot (`src/server/logs.ts`, `radar-erros.ts`, `bot/`):**
   - Tokens, senhas, chaves e PII desnecessária são filtrados/sanitizados antes de gravar?
5. **Atualizar `.lgpd/`:** atualizar `.lgpd/data-map.md`, `.lgpd/ROPA.md`, `.lgpd/gaps.md` e `.lgpd/STATUS.md` após cada auditoria ou correção aplicada.
