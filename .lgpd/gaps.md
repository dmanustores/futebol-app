# Gap Analysis LGPD e Plano Seguro da Fase 2

**Projeto:** Peneira FC (`Futebol-App`)  
**Data:** 15/12/2026  
**Classificação:** Distinção explícita entre **obrigação legal expressa** e **boa prática de engenharia**.

---

## Gaps identificados no código e na operação

### Prioridade P0 — Alta (Impacto direto em direitos, transparência ou dados bancários)

1. **Autoexclusão e anonimização não limpam `google_id` (nem ocultam ranking na rota Superadmin)** `[RESOLVIDO NA FASE 2 — 15/12/2026]`
   - **Onde:** `app/api/me/excluir-conta/route.ts` e `app/api/superadmin/usuarios/[usuarioId]/anonimizar/route.ts`.
   - **Solução aplicada:** ambos passam a limpar `google_id: null` e `anonimizar/route.ts` força `mostrar_no_ranking: false`.

2. **Termo de Consentimento e Privacidade (`/termos`) desatualizado perante os Arts. 9º e 18º** `[RESOLVIDO NA FASE 2 — 15/12/2026]`
   - **Onde:** `app/(publico)/termos/page.tsx` e `src/domain/lgpd.ts` (Versão `2026-12-v2`).
   - **Solução aplicada:** publicados Controlador (`DmanuStores/Peneira-FC`), canal ATPP via WhatsApp `(14) 99615-8430`, transparência sobre Google OAuth, IA (Gemini/Groq/OpenRouter), Bot WhatsApp, Gol por voz, transferência internacional, lista completa dos direitos do Art. 18 e nota etária (18+).

3. **Envio de comprovantes Pix (com CPF/nome/conta) para APIs externas de IA** `[RESOLVIDO OPERACIONALMENTE — 15/12/2026]`
   - **Onde:** `src/server/validar-comprovante-ia.ts` e `src/server/resumo-ia.ts`.
   - **Ação operacional concluída (15/12/2026):** Gemini API (projeto `Futebol-App`) migrada para **Paid Tier / Nível 1** (pré-pagamento sem recarga automática, sob termos que proíbem uso de inputs para treino) e **Groq** validado em *Data Controls* (sem retenção/treinamento); caso `OPENROUTER_API_KEY` venha a ser ativada no futuro, validar ZDR antes.
   - **Nota técnica pós-revisão:** `analisarComprovantePdfLocal` (`src/server/validar-comprovante-local.ts`) hoje retorna `pagador_nome: null`, portanto priorizá-lo sobre a IA em PDFs geraria falsos alertas de pagador divergente no Financeiro. Mantido o fluxo atual até que o parser local suporte extração de `pagador_nome`.

---

### Prioridade P1 — Média (Direitos do titular, prova de consentimento e rastros residuais)

4. **Ausência de canal/botão de acesso e portabilidade dos dados (DSAR — Art. 18, II e V)** `[RESOLVIDO NA FASE 2 — 15/12/2026]`
   - **Onde:** `app/api/me/exportar-dados/route.ts`, `src/domain/lgpd.ts` e `src/components/TermoPerfilCard.tsx`.
   - **Solução aplicada:** implementado download estruturado em JSON com rate-limit em memória, auditoria e whitelist estrita de campos.

5. **Falta de versionamento no aceite do termo** `[RESOLVIDO NA FASE 2 — 15/12/2026]`
   - **Onde:** `supabase/migrations/0034_lgpd_termo_versao.sql`, `app/api/me/aceitar-termo/route.ts`, `app/(app)/perfil/page.tsx` e `src/components/TermoPerfilCard.tsx`.
   - **Solução aplicada:** coluna `termo_versao` em `usuarios` com fallback seguro caso a migration ainda não tenha sido aplicada, além de aviso não-bloqueante para aceitar `v2`.

6. **Rastros residuais na autoexclusão/anonimização e lacunas de retenção automática** `[RESOLVIDO PARCIALMENTE NA FASE 2 — 15/12/2026]`
   - **Solução aplicada:** limpeza imediata de `login_tentativas`, `pagamentos.pagador_comprovante` (para `enviado_por`), `feedbacks` e prints no Storage na exclusão/anonimização, além de expurgo periódico de `logs` globais (`grupo_id IS NULL` > 90 dias) e teto de 180 dias em `erros_sistema` no `src/server/tick.ts`.

---

### Prioridade P2 — Baixa / Boas práticas e governança externa

7. **Separação da chave HMAC (`CRON_SECRET` reutilizado para OAuth e tokens de comprovante)**
   - **Onde:** `src/server/auth/google-oauth.ts` e `src/server/validar-comprovante-ia.ts`.
   - **Natureza:** boa prática de engenharia (segregação de segredos). Suportar `AUTH_HMAC_SECRET` opcional com fallback para `CRON_SECRET` evita quebra de deploy caso a variável nova ainda não esteja na Vercel.

8. **Governança externa e revisão jurídica**
   - Documentar e arquivar DPAs / SCCs (Supabase, Vercel, Render, Google, Groq, OpenRouter).
   - Realizar revisão jurídica formal quando o app passar a ter operação comercial recorrente de maior porte.

---

## Plano Seguro para a Fase 2 (Execução Aditiva — Risco Mínimo)

Quando você autorizar, cada item abaixo pode ser aplicado **isoladamente** e validado com `npx tsc --noEmit`, `npx eslint` e `npm test`:

1. **Passo 2.1 (P0 — Cirúrgico):** Atualizar `app/api/me/excluir-conta/route.ts` e `app/api/superadmin/usuarios/[usuarioId]/anonimizar/route.ts` para limpar `google_id: null`, apagar `login_tentativas` do telefone original e garantir `mostrar_no_ranking: false`.
2. **Passo 2.2 (P0 — Sem risco de runtime):** Atualizar `app/(publico)/termos/page.tsx` com a política completa (Controlador, canal ATPP, terceiros, IA, WhatsApp, Gol por voz, transferência internacional e todos os direitos do Art. 18) e nota etária (18+).
3. **Passo 2.3 (P1 — 100% Aditivo):** Criar `GET /api/me/exportar-dados` (download JSON dos próprios dados do titular) e botão *"Baixar meus dados"* em `src/components/TermoPerfilCard.tsx`.
4. **Passo 2.4 (P1 — Aditivo via migration):** Criar migration adicionando `termo_versao text` em `usuarios` e atualizar `/api/me/aceitar-termo`.
5. **Passo 2.5 (P0/P1 — Opcional após validar):** Em `src/server/validar-comprovante-ia.ts`, tentar leitura local do PDF (`unpdf`) antes de acionar API externa de IA; e adicionar limpeza periódica para `logs` globais (> 90 dias) e `feedbacks`/`erros_sistema` muito antigos (> 180 dias) no `tick.ts`.
