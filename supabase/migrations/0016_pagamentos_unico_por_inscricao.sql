-- Etapa 16: Impede mais de um pagamento ativo (não contestado e não estornado) para a mesma inscrição.
-- Se houver contestação ou estorno, o jogador continua podendo enviar um novo comprovante.

create unique index if not exists idx_pagamentos_inscricao_ativa_unica
  on pagamentos (inscricao_id)
  where not contestado
    and not estornado;
