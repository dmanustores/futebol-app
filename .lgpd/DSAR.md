# DSAR — Procedimento e Modelos de Resposta ao Titular (LGPD Arts. 18 e 19)

**Projeto:** Peneira FC (`Futebol-App`)  
**Controlador:** `DmanuStores/Peneira-FC`  
**Canal de Privacidade (ATPP):** WhatsApp `(14) 99615-8430`  
**Data:** 29/12/2026

---

## 1. Fluxo de Atendimento (Autoatendimento + Canal Humano)

### A. Via Autoatendimento no Aplicativo (`/perfil`)
- **Acesso e Portabilidade (Art. 18, II e V):** O próprio titular baixa seus dados em JSON estruturado pelo botão **Baixar meus dados** (`GET /api/me/exportar-dados`).
- **Correção (Art. 18, III):** Edição direta de apelido, posição, número da camisa e visibilidade no ranking (`/perfil`). Alteração de nome/telefone também pode ser solicitada ao ADM ou pelo canal de privacidade.
- **Revogação / Opt-out (Art. 18, IX):** Desativação de notificações Push no navegador/perfil e ocultação no ranking (`mostrar_no_ranking = false`).
- **Eliminação / Anonimização (Art. 18, IV e VI):** Botão **Excluir minha conta** (`POST /api/me/excluir-conta`) com efeito imediato.

### B. Via Canal Humano (WhatsApp `(14) 99615-8430`)
1. **Confirmação de identidade:** Confirmar que o número de WhatsApp solicitante corresponde ao `telefone` cadastrado na conta (ou solicitar confirmação de dados cadastrais + grupo participante caso entre por outro número). Nunca enviar dados pessoais completos sem validar a titularidade.
2. **Localização dos dados:** Consultar conta em `usuarios`, vínculos em `membros`, `inscricoes`, `pagamentos`, `pagamentos_mp`, `creditos_membros`, `mensalidades_membros`, `estatisticas_rodada` e `feedbacks` (ou usar a rotina de `/api/me/exportar-dados` / `/api/superadmin/usuarios/[id]/anonimizar`).
3. **Prazos legais (Art. 19 LGPD + Art. 14 Res. CD/ANPD nº 2/2022):**
   - **Declaração simplificada de confirmação/acesso:** imediata (ou até **15 dias** se não automatizada; **em dobro** para ATPP quando aplicável).
   - **Declaração completa (origem, critérios, finalidade, compartilhamento):** até **15 dias** (padrão) / até **30 dias** (ATPP elegível).

---

## 2. Modelos Prontos de Resposta

### Modelo 1 — Confirmação de Recebimento
> Olá! Recebemos sua solicitação sobre proteção de dados no **Peneira FC**. Para sua segurança, confirmamos que este atendimento é referente à conta vinculada ao número `[TELEFONE]`. Responderemos ao seu pedido dentro do prazo legal.

### Modelo 2 — Acesso / Portabilidade (Art. 18, II e V)
> Olá! Seus dados pessoais tratados pelo **Peneira FC** já estão disponíveis para download imediato em formato estruturado (`JSON`) acessando **Perfil → Privacidade e LGPD → Baixar meus dados**. Caso prefira, segue em anexo/resumo o relatório completo referente à sua conta, contendo dados cadastrais, grupos, inscrições, pagamentos, créditos, estatísticas e compartilhamentos previstos na Política de Privacidade (`/termos`).

### Modelo 3 — Correção de Dados (Art. 18, III)
> Olá! Confirmamos que a atualização dos seus dados (`[CAMPOS ALTERADOS]`) foi realizada com sucesso em nossa base. Você já pode conferir as informações atualizadas na tela **Perfil** do aplicativo.

### Modelo 4 — Exclusão / Anonimização (Art. 18, IV e VI)
> Olá! Confirmamos a exclusão/anonimização da sua conta no **Peneira FC**. Seu nome, telefone, e-mail e vínculo Google foram removidos/anonimizados, suas sessões foram encerradas, assinaturas de notificação Push e prints/feedbacks foram excluídos e seus vínculos nos grupos foram inativados. Apenas estatísticas esportivas agregadas sem identificação pessoal permanecem no histórico coletivo dos grupos, conforme informado em `/termos`.

### Modelo 5 — Revogação de Consentimento (Art. 18, IX)
> Olá! Confirmamos a revogação do seu consentimento para `[FINALIDADE: ex. notificações Push / exibição no ranking]`. A alteração já está ativa. Caso deseje encerrar totalmente o tratamento, você também pode utilizar a opção **Excluir minha conta** no menu **Perfil**.
