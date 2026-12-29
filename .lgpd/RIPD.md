# RIPD — Relatório de Impacto à Proteção de Dados Pessoais (LGPD Art. 38)

**Projeto:** Peneira FC (`Futebol-App`)  
**Controlador:** `DmanuStores/Peneira-FC`  
**Canal de Privacidade (ATPP):** WhatsApp `(14) 99615-8430`  
**Data:** 29/12/2026  
**Enquadramento preliminar:** Agente de Tratamento de Pequeno Porte (Res. CD/ANPD nº 2/2022) — elaborado preventivamente como boa prática de governança.

---

## 1. Descrição Geral do Tratamento

O Peneira FC é uma aplicação web/PWA para organização de grupos fechados de futebol amador (acesso por código de convite), com lista semanal, sorteio equilibrado de times, conferência de pagamentos Pix/Mercado Pago, estatísticas esportivas e bot opcional no WhatsApp.

---

## 2. Dados e Titulares Envolvidos

- **Titulares:** Jogadores adultos (18+) participantes de grupos privados e convidados eventuais.
- **Dados tratados:**
  - Cadastrais e contato: nome, apelido, telefone (WhatsApp), e-mail opcional, `google_id`.
  - Autenticação: hash `bcrypt` da senha, hash `SHA-256` de sessão, logs de tentativas.
  - Financeiros/pagamento: valor, E2EID Pix, data/hora, imagem/PDF do comprovante Pix (temporário), nome do pagador extraído (`pagador_comprovante`), IDs de pagamento Mercado Pago.
  - Esportivos: posição, estrelas, advertências, presença, gols, assistências, vitórias.
  - Suporte/telemetria: relatos de feedback, print opcional, rotas recentes, `user_agent`, `viewport`.
  - Dados sensíveis (Art. 5º, II): **não coletados intencionalmente**.

---

## 3. Necessidade e Proporcionalidade

- **Minimização:** Telefone fica visível apenas para ADM, Fiscal e Superadmin; não há trackers de publicidade nem analytics de terceiros; comprovantes Pix são apagados automaticamente toda quarta-feira às 23:59; estatísticas históricas são desvinculadas na exclusão de conta.
- **Alternativa humana:** A leitura automática de comprovante Pix por IA não toma decisão definitiva sem revisão: ADM e Fiscal podem aprovar, contestar ou estornar manualmente na lista e no Financeiro.

---

## 4. Matriz de Riscos aos Titulares e Medidas Mitigadoras

| Tratamento de Maior Risco | Risco Identificado | Probabilidade | Gravidade | Medidas Técnicas e Administrativas Aplicadas | Risco Residual |
|---|---|---|---|---|---|
| **1. Análise de comprovantes Pix por IA** (`validar-comprovante-ia.ts`) | Exposição de nome completo, CPF parcial/total e dados bancários contidos no comprovante enviado a APIs externas | Baixa | Alta | Bucket privado (`public = false`, URL assinada 30 min); exclusão semanal automática (quarta 23:59); Gemini em **Paid Tier (Nível 1)** sem treino; Groq validado sem retenção/treino; validação local (`unpdf` / regex) disponível | **Baixo** |
| **2. Pagamentos e OAuth Mercado Pago** (`0036`, `0037`) | Acesso indevido a tokens OAuth do grupo ou adulteração de webhooks | Baixa | Alta | RLS habilitada sem políticas públicas (`0036`, `0037`); validação de assinatura HMAC no webhook (`/api/webhooks/mercadopago`); segredos no servidor (`import "server-only"`) | **Baixo** |
| **3. Bot WhatsApp (Baileys)** (`bot/`) | Exposição de apelidos e status de pagamento em grupo errado ou uso abusivo de comandos | Baixa | Média | Vinculação explícita por `grupo_id` e configuração do ADM; anti-spam (60s/comando, 10s/grupo, máx. 6 respostas/5 min); opção de desativar bot no grupo | **Baixo** |
| **4. Vazamento ou acesso não autorizado ao banco** | Exposição de telefones, nomes ou histórico de contas | Baixa | Alta | RLS em todas as tabelas (`test:rls` 31/31); acesso exclusivo via `service_role` no backend; senhas `bcrypt`; sessões `SHA-256` em cookie `httpOnly`/`secure`; rate-limit IP e telefone; CSP e headers restritivos | **Baixo** |
| **5. Participação eventual de menores (14–17)** | Tratamento de dados de adolescente sem ciência do responsável | Média | Média | Grupos fechados por convite presencial; aviso expresso em `/termos` exigindo 18+ ou supervisão direta de responsável legal no grupo presencial | **Baixo–Médio** (recomenda-se reforçar aviso no fluxo de cadastro) |

---

## 5. Conclusão

Os tratamentos atuais não configuram alto risco cumulativo nos termos do Art. 4º da Res. CD/ANPD nº 2/2022, mantendo **risco residual baixo** após as salvaguardas implementadas. Este RIPD deve ser revisado sempre que houver nova integração de pagamento, coleta de novos dados pessoais ou mudança relevante de escala.
