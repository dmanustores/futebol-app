# Runbook e Registro de Incidentes de Segurança (Res. CD/ANPD nº 15/2024)

**Projeto:** Peneira FC (`Futebol-App`)  
**Criado em:** 15/12/2026

---

## 1. Fluxo rápido em caso de incidente real

1. **Registrar `T+0` (ciência do incidente):** anotar data, hora exata e quem identificou.
2. **Conter e preservar evidências antes de apagar logs:**
   - Rotacionar imediatamente segredos suspeitos (`SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `WHATSAPP_BOT_SECRET`, chaves Gemini/Groq/OpenRouter, VAPID).
   - Se envolver sessões comprometidas: invalidar registros em `sessoes`.
   - Exportar/preservar cópia dos registros afetados de `logs` e `erros_sistema`.
3. **Triagem de notificabilidade à ANPD e titulares (Art. 5º Res. CD/ANPD nº 15/2024):**
   - Exige impacto relevante a direitos/liberdades **E** ao menos 1 critério específico (dados sensíveis, de menores, financeiros, de autenticação, em larga escala ou indisponibilidade/integridade crítica).
   - **Prazo legal:** **3 dias úteis** da ciência para controlador padrão; **6 dias úteis** para ATPP elegível nos termos da Res. 2/2022 + Res. 15/2024.
   - Em incidente relevante com dúvida jurídica, acionar imediatamente advogado(a) especialista em proteção de dados.
4. **Registro interno obrigatório por 5 anos (Art. 10 Res. 15/2024):** todo incidente relevante (mesmo que não atinja critério de comunicação externa) deve constar na tabela abaixo com causa, dados afetados, titulares estimados, medidas de contenção e decisão fundamentada.

---

## 2. Histórico de Incidentes (retenção mínima: 5 anos)

| ID | Data/Hora Ciência (`T+0`) | Descrição e Escopo | Dados / Titulares Afetados | Medidas de Contenção | Notificável (ANPD/Titular)? | Status |
|---|---|---|---|---|---|---|
| — | — | Nenhum incidente de segurança registrado até 15/12/2026. | — | — | — | — |
