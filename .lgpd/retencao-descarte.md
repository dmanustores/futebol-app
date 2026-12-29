# Política de Retenção e Descarte de Dados (LGPD Arts. 15 e 16)

**Projeto:** Peneira FC (`Futebol-App`)  
**Controlador:** `DmanuStores/Peneira-FC`  
**Data:** 29/12/2026

---

## 1. Tabela de Retenção por Tipo de Dado

| Dado / Tabela | Prazo de Retenção | Base / Motivo | Forma de Descarte |
|---|---|---|---|
| **Comprovantes Pix** (arquivos no Storage `comprovantes`) | Até **quarta-feira às 23:59** da semana do jogo | Minimização (Art. 6º, III) após conferência | Exclusão automática no Supabase Storage (`executarLimpezaComprovantesGrupo` em `src/server/storage.ts`) |
| **Tentativas de login** (`login_tentativas`) | **7 dias** | Segurança / prevenção a força bruta | Exclusão automática em `src/server/tick.ts` (ou imediata na autoexclusão) |
| **Rate limits persistentes** (`rate_limits`) | Até `expira_em` | Proteção contra abuso | Exclusão automática em `src/server/tick.ts` |
| **Sessões** (`sessoes`) | Até **30 dias** (ou logout / exclusão / troca de senha) | Autenticação | `DELETE` no banco e limpeza de cookie `httpOnly` |
| **Logs operacionais de grupo** (`logs` com `grupo_id`) | Configurável pelo ADM: **15, 30 (padrão), 60 ou 90 dias** | Auditoria e segurança | Exclusão automática em `src/server/tick.ts` |
| **Logs globais do sistema** (`logs` com `grupo_id IS NULL`) | **90 dias** | Auditoria global | Exclusão automática em `src/server/tick.ts` |
| **Jogos, inscrições, pagamentos e lotes** (`jogos`, `inscricoes`, `pagamentos`, `pagamentos_pix_lotes`) | **90 dias** após a data do jogo | Organização da rodada e histórico financeiro recente | Exclusão automática em `src/server/tick.ts` |
| **Feedbacks e prints anexados** (`feedbacks` + Storage) | **90 dias** após `status = 'resolvido'` (ou imediato na autoexclusão) | Suporte técnico | Exclusão automática em `src/server/tick.ts` e `BUCKET_COMPROVANTES.remove` |
| **Radar de erros** (`erros_sistema`) | **90 dias** após `resolvido`/`ignorado`; máximo **180 dias** para qualquer erro | Observabilidade técnica | Exclusão automática em `src/server/tick.ts` |
| **Conta do usuário** (`usuarios`, `membros`, `push_subscriptions`) | Enquanto a conta estiver ativa | Execução do serviço | Na autoexclusão (`/api/me/excluir-conta`) ou anonimização (`/api/superadmin/usuarios/[id]/anonimizar`): anonimização de `nome`/`telefone`, remoção de `email`/`google_id`, inativação de `membros`, remoção de `push_subscriptions` e `sessoes` |
| **Estatísticas esportivas** (`estatisticas_rodada`) | Permanente de forma **anonimizada** após exclusão da conta | Preservar histórico esportivo coletivo do grupo | Desvinculada da identidade do titular (`Usuário removido` / `Removido` + `mostrar_no_ranking = false`) |

---

## 2. Backups e Fornecedores

- **Backups do banco (Supabase):** Os backups automáticos gerenciados pelo provedor seguem a janela de retenção do plano contratado (tipicamente 7 a 30 dias), sendo sobrescritos ciclicamente. Em caso de restauração de backup, deve-se reaplicar eventuais solicitações de exclusão registradas no período.
- **APIs de IA (Gemini / Groq):** Configuradas sem retenção para treinamento (Paid Tier / Data Controls).
- **Mercado Pago / OAuth:** Dados de transação financeira processados diretamente no Mercado Pago seguem também as obrigações fiscais e regulatórias aplicáveis ao provedor de pagamento.

---

## 3. Enquadramento no Marco Civil da Internet (Lei nº 12.965/2014, Art. 15) — Operação como Pessoa Física (PF)

- **Situação atual:** O controlador opera como **Pessoa Física (PF)**, sem constituição como pessoa jurídica (CNPJ).
- **Regra legal:** O Art. 15 do Marco Civil da Internet impõe a guarda obrigatória de registros de acesso a aplicações de internet (data, hora e IP) por **6 meses** exclusivamente ao *"provedor de aplicações de internet constituído na forma de **pessoa jurídica** e que exerça essa atividade de forma organizada, profissionalmente e com fins econômicos"*.
- **Enquadramento:** **Dispensado da obrigação legal de retenção por 6 meses** enquanto operar como PF. O aplicativo mantém logs operacionais (`logs`: 30–90 dias), tentativas de login (`login_tentativas`: 7 dias) e sessões (`sessoes`: até 30 dias) estritamente para segurança e auditoria (Art. 46 da LGPD). Caso o aplicativo passe a operar sob **CNPJ** com fins econômicos, implementar retenção de 180 dias para registros de acesso (data, hora e IP).
