# Guia de Governança Externa, DPAs, Backups e Pré-Venda (Peneira FC)

Este documento reúne os itens **externos ao código-fonte** necessários para fechar os 40 requisitos de conformidade antes de iniciar a venda pública de assinaturas (**Basic** e **Pro**).

---

## 1. Contratos com Operadores (DPAs / SCCs — LGPD Arts. 33 e 39)

Arquive em pasta jurídica própria (ex.: Google Drive / Notion privado) a cópia ou aceite dos termos de processamento de dados (*Data Processing Addendum*) e Cláusulas-Padrão Contratuais (SCCs):

| Operador | Finalidade no App | Onde verificar / assinar DPA |
|---|---|---|
| **Supabase** (`us-west-2`) | Banco Postgres, Auth/Sessões e Storage privado `comprovantes` | Dashboard Supabase → Organization Settings → Legal / DPA |
| **Vercel** | Hospedagem Next.js e logs de runtime | Dashboard Vercel → Team Settings / `vercel.com/legal/dpa` |
| **Provedor do Bot** (ex.: Render) | Hospedagem do micro-serviço Baileys (`bot/`) | Painel do provedor / DPA padrão |
| **Google LLC (Gemini API)** | Validação de comprovantes Pix e resumo de feedbacks (> 90 chars) | Projeto em **Paid Tier (Nível 1)** + Google Cloud / Gemini API Data Processing Terms |
| **Groq Inc.** | Fallback Vision de comprovantes Pix | Console Groq → Data Controls (sem retenção/treino) + DPA |
| **OpenRouter** *(se ativado)* | Fallback Vision opcional | Ativar apenas com **Zero Data Retention (ZDR)** habilitado |

---

## 2. Backups Automatizados e Continuidade (Supabase Free)

- Como o projeto opera no **Supabase Free** (sem backup diário gerenciado/PITR do plano Pro), o repositório inclui scripts próprios de backup e restauração verificada:
  1. **Gerar backup comprimido com checksum SHA-256:** `npm run backup:db` (salva em `backups/backup-YYYY-MM-DD-HH-MM-SS.json.gz`, fora do Git).
  2. **Validar integridade sem alterar o banco (dry-run):** `npm run restore:db -- backups/arquivo.json.gz`.
  3. **Restaurar em caso de incidente:** `npm run restore:db -- backups/arquivo.json.gz --confirm`.
  4. **Rotina recomendada:** executar `npm run backup:db` semanalmente (ou via tarefa agendada/GitHub Action privada) e guardar cópia em armazenamento externo (ex.: Google Drive privado).
- **Segregação de segredos na Vercel:** definir `AUTH_HMAC_SECRET` (mínimo 32 caracteres aleatórios) nas variáveis de ambiente de Produção da Vercel para separar a assinatura de cookies OAuth e tokens de comprovante do `CRON_SECRET`.

---

## 3. Checklist Pré-Venda de Assinaturas (Código de Defesa do Consumidor)

Antes de abrir checkout ou página pública de preços para **Basic** e **Pro**:

1. **Identificação do Fornecedor (Art. 31 CDC / Decreto 7.962/2013):**
   - Exibir de forma visível no rodapé e em `/termos`: Razão Social ou Nome Completo, **CNPJ** (ou CPF, se pessoa física), endereço físico/eletrônico e canal de atendimento.
2. **Transparência de Preços e Cobranças (Art. 6º, III e Art. 31 CDC):**
   - Criar página pública `/planos` listando claramente o que está no **Free**, **Basic** e **Pro**, valor mensal/anual em `R$`, periodicidade de renovação e forma de pagamento.
3. **Cancelamento e Reembolso (Art. 49 CDC):**
   - Garantir botão/fluxo simples de **cancelamento de assinatura** no painel do ADM (sem exigir contato telefônico dificultoso) e **reembolso integral em até 7 dias corridos** da primeira contratação.
4. **Publicidade e Depoimentos (se criar landing page):**
   - Usar apenas depoimentos reais e verificáveis; não prometer resultados garantidos ou recursos que não existam no plano contratado.
5. **Atualizar versão do Termo:**
   - Após inserir CNPJ/razão social e link de `/planos` em `app/(publico)/termos/page.tsx`, atualizar `VERSAO_TERMO_LGPD` em `src/domain/lgpd.ts` para `"2026-12-v3"` para registrar novo aceite dos usuários.
