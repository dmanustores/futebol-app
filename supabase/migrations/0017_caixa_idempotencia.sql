-- Etapa 17: Idempotência em lançamentos manuais do caixa mensal
-- Evita duplicidade por clique duplo ou retry de rede quando o cliente envia idempotency_key.

alter table caixa_movimentacoes
  add column if not exists idempotency_key text;

create unique index if not exists idx_caixa_movimentacoes_idempotency
  on caixa_movimentacoes (caixa_mes_id, idempotency_key)
  where idempotency_key is not null;
