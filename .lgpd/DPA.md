# DPA — Acordos de Tratamento de Dados com Fornecedores (LGPD Art. 39)

**Projeto:** Peneira FC (`Futebol-App`)  
**Controlador:** `DmanuStores/Peneira-FC`  
**Data:** 29/12/2026

> Conforme o Art. 39 da LGPD, o operador deve realizar o tratamento segundo as instruções fornecidas pelo controlador. Este documento consolida os DPAs dos fornecedores utilizados e um modelo-base para novos prestadores.

---

## 1. Inventário de DPAs dos Fornecedores Atuais

| Fornecedor | Papel LGPD | Dados Tratados | Região | Status / Onde Encontrar o DPA |
|---|---|---|---|---|
| **Supabase** | Operador | Banco Postgres e Storage privado (`comprovantes`) | `us-west-2` (EUA) | DPA padrão incorporado aos Termos / painel da organização (`supabase.com/legal/dpa`) com SCCs. **Ação:** baixar cópia assinada/aceita no painel e arquivar. |
| **Vercel** | Operador | Hospedagem Next.js, tráfego HTTP e logs de runtime | EUA / Edge Global | DPA padrão disponível em `vercel.com/legal/dpa` (com SCCs). **Ação:** confirmar aceite no painel da conta/time. |
| **Google LLC (Gemini API)** | Operador | Imagens/PDFs de comprovantes Pix e textos de feedback > 90 chars | EUA / Global | Projeto em **Paid Tier (Nível 1)** (confirmado em 15/12/2026) sob Cloud Data Processing Addendum (`cloud.google.com/terms/data-processing-addendum`), sem uso de inputs para treinamento. |
| **Google LLC (OAuth)** | Controlador independente / Provedor de identidade | `sub`, `email`, `nome` no login social | EUA | Termos da Google Identity API; uso opcional mediante ação explícita do titular. |
| **Groq Inc.** | Operador (fallback Vision) | Imagem de comprovante Pix quando Gemini falha | EUA | **Validado em 15/12/2026** em *Data Controls* (sem retenção/treinamento). DPA disponível via `groq.com/legal` / Trust Center. |
| **OpenRouter** | Operador (fallback opcional) | Imagem de comprovante Pix (se `OPENROUTER_API_KEY` estiver ativa) | EUA | **Atenção:** confirmar Zero Data Retention (ZDR) e DPA antes de ativar em produção. |
| **Mercado Pago** | Controlador independente / Operador de pagamento | Tokens OAuth do grupo, cobranças Pix/checkout e webhooks | Brasil / América Latina | Termos e Política de Privacidade do Mercado Pago Developers vinculados à conta conectada pelo ADM do grupo. |
| **Hospedagem Bot WhatsApp** (ex.: Render) | Operador | Sessão Baileys e mensagens enviadas no grupo | Verificar no painel | Baixar DPA no painel do provedor (`render.com/dpa` ou equivalente) e confirmar região. |

---

## 2. Cláusulas Essenciais para Novos Fornecedores (Modelo-Base Art. 39)

Caso seja contratado qualquer novo operador (ex.: envio de e-mail, CRM, monitoramento externo, hospedagem dedicada), exigir por contrato ou DPA:

1. **Objeto e instruções documentadas:** O operador tratará dados pessoais exclusivamente para prestar o serviço contratado e conforme instruções do Controlador (`DmanuStores/Peneira-FC`).
2. **Confidencialidade:** Pessoal autorizado sujeito a obrigação contratual ou legal de sigilo.
3. **Segurança (Art. 46):** Adoção de criptografia em trânsito (TLS) e em repouso, controle de acesso mínimo e proteção contra acessos não autorizados.
4. **Subcontratação:** Vedada subcontratação de suboperadores sem comunicação prévia ou equivalência de obrigações de proteção de dados.
5. **Comunicação de incidentes:** Notificação ao Controlador em prazo hábil (preferencialmente até **24–48 horas** após ciência) para viabilizar o cumprimento do prazo legal perante a ANPD (Res. CD/ANPD nº 15/2024).
6. **Apoio aos direitos dos titulares:** Cooperação para atender pedidos de acesso, correção, portabilidade e eliminação (Art. 18 LGPD).
7. **Transferência internacional (Arts. 33–36):** Adoção de Cláusulas-Padrão Contratuais (Res. CD/ANPD nº 19/2024) ou mecanismo reconhecido (Res. CD/ANPD nº 32/2026 para UE/EEE).
8. **Término do contrato:** Devolução ou eliminação segura dos dados pessoais ao encerramento da prestação de serviços, salvo obrigação legal de guarda.
