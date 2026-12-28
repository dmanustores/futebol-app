-- Adiciona hora opcional (HH:MM) às movimentações manuais do caixa mensal
ALTER TABLE public.caixa_movimentacoes
  ADD COLUMN IF NOT EXISTS hora_movimentacao text
  CHECK (hora_movimentacao IS NULL OR hora_movimentacao ~ '^([01]\d|2[0-3]):[0-5]\d$');
