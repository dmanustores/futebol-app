-- Permite sobrescrever o local apenas para um jogo específico (rodada),
-- mantendo o local padrão do grupo intacto para as rodadas seguintes.
ALTER TABLE public.jogos
  ADD COLUMN IF NOT EXISTS local_override_nome text,
  ADD COLUMN IF NOT EXISTS local_override_url text,
  ADD COLUMN IF NOT EXISTS local_override_lat double precision,
  ADD COLUMN IF NOT EXISTS local_override_lng double precision;
