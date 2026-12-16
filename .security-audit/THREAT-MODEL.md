# Threat Model — Peneira FC (`Futebol-App`)

**Data:** 16/12/2026  
**Versão de referência:** `main` (`8965aa7` + alterações locais não commitadas de caixa/sorteio)  
**Metodologia:** `cloudflare/security-audit-skill` (`.agent/skills/security-audit/THREAT-MODEL.md`)

---

## 1. Atores e Níveis de Confiança

| Ator | Descrição | Privilégios / Limite esperado |
|---|---|---|
| **Anônimo** | Visitante sem cookie `futebol_sessao` | Acessa `/login`, `/cadastro/[codigoConvite]`, `/termos`, `/api/health`, fluxos OAuth Google e `/api/radar-erros` (write-only com rate limit). |
| **Jogador / Membro (`membro`)** | Usuário autenticado com vínculo `ativo` no grupo | Visualiza lista, times, partidas, ranking, seu perfil/DSAR e envia seu comprovante Pix. **Não** deve ver telefone de colegas, notas/estrelas internas (exceto próprio grupo quando exibido na gestão), dados de outros grupos nem alterar configurações. |
| **Fiscal (`papel_fiscal`)** | Membro com papéis granulares configurados pelo ADM | Opera apenas as seções explicitamente habilitadas em `permissoes` (`cfg.*`, `sort.*`, `fin.*`, `part.*`, `mem.*`, `lista.*`). **Não** deve alterar seções não habilitadas nem executar ações exclusivas de ADM (ex.: reabrir dia de partidas, alterar chave Pix sem `cfg.dados`). |
| **ADM do Grupo (`papel_adm`)** | Gestor do grupo | Controla integralmente **apenas** os grupos onde possui `papel_adm = true`. **Não** deve afetar dados ou credenciais globais de membros em outros grupos. |
| **Superadmin (`is_superadmin`)** | Administrador global da plataforma | Acesso total em `/superadmin/**` e gestão multi-grupo. Quando alterna para **Modo Jogador** (`futebol_modo = "jogador"`), deve perder todos os privilégios de Superadmin/ADM/Fiscal na sessão. |
| **Bot WhatsApp (`bot/`)** | Serviço Node/Baileys hospedado externamente | Comunica-se com o Next.js usando `WHATSAPP_BOT_SECRET` (Bearer/header) e responde apenas aos grupos vinculados via `whatsapp_grupo_jid`. |
| **Cron (`/api/tick`)** | Agendador externo | Autenticado exclusivamente via `Authorization: Bearer <CRON_SECRET>` com comparação em tempo constante. |

---

## 2. Ativos Críticos e Fronteiras de Confiança

1. **Isolamento Multi-Tenant (`grupo_id`):**
   - Banco Supabase usa `SUPABASE_SERVICE_ROLE_KEY` no backend Next.js (`import "server-only"`), contornando RLS.
   - **Invariante:** toda rota que recebe ID secundário (`membroId`, `inscricaoId`, `pagamentoId`, `sorteioId`, `partidaId`, `jogoId`, `advertenciaId`, `caixaMesId`, `comprovante_path`) **deve** resolver o `grupo_id` real no banco e validar que **todos** os objetos relacionados pertencem ao mesmo `grupo_id`/`jogo_id`.
2. **Integridade Financeira (Pix, Comprovantes, Créditos e Caixa):**
   - **Invariante:** baixa automática (`status_pagamento = "pago"`) não pode ocorrer sem confirmação determinística de valor compatível e identificação/rastreabilidade de transação (ou sinalização explícita de conferência ao ADM), nem sobre jogos `cancelado`/`encerrado`, e entradas em `creditos_membros` devem ser atômicas/idempotentes.
3. **Credenciais Globais (`usuarios`) e Fluxo OAuth (`Google`):**
   - `usuarios` é compartilhada entre múltiplos grupos (login por `telefone` + `senha_hash` e vínculo `google_id`).
   - **Invariante:** vínculo automático de OAuth não pode confiar em `email` não verificado; rotas secundárias que testam `senha_hash` devem aplicar os mesmos limites (`ip-rate-limit`, `login_tentativas` e expiração de senha temporária) que `/api/auth/login`; ADMs locais não devem conseguir sequestrar contas com vínculos em outros grupos.
4. **Fronteira LLM (`Gemini` / `Groq` / `OpenRouter`):**
   - Arquivos de comprovante Pix e textos de feedback são **entradas não confiáveis de usuário**.
   - **Invariante:** instruções do auditor de IA devem ficar separadas em `systemInstruction`/`role: "system"`, e controles determinísticos no servidor devem impedir que a saída do modelo aprove valores nulos ou comprovantes sem identificação válida.
5. **Fronteira de Rede do Servidor (SSRF / Disponibilidade):**
   - **Invariante:** fetch de links externos informados por usuário/gestor (`/api/geo`, `config`, `bot`) não deve seguir redirecionamentos cegamente (`redirect: "follow"`) nem ler corpos ilimitados; o servidor HTTP do bot não deve derrubar o processo por headers malformados antes da autenticação.

---

## 3. Escopo de Auditoria Recomendado (`Wanted` / `Not wanted`)

* **Prioridade (`Wanted`):** isolamento cross-group, bypass de permissões granulares (`Fiscal` vs `ADM`), account takeover em auth/OAuth/reset de senha, bypass de validação financeira/Pix e prompt injection com impacto em mutação de banco, vazamento de telefone/PII e SSRF/DoS no bot.
* **Fora de escopo automático (`Not wanted` para auditorias de diff):** recomendações cosméticas de checklist sem caminho de ataque alcançável ou avisos teóricos de infraestrutura já mitigados por deploy padrão quando sinalizados como `needs_validation`.
