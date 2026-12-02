-- Etapa 12: Impede reutilização do mesmo código E2EID Pix (32 caracteres)
-- em pagamentos ativos (não contestados e não estornados).
-- O filtro `length(btrim(codigo_transacao)) = 32` preserva eventuais registros
-- antigos de teste sem bloquear a aplicação da migration.

create unique index if not exists idx_pagamentos_codigo_pix_unico_ativo
  on pagamentos (upper(btrim(codigo_transacao)))
  where not contestado
    and not estornado
    and length(btrim(codigo_transacao)) = 32;
