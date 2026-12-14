-- Etapa 33: Horário prorrogado de término do jogo (evita encerramento automático com partidas rolando).
alter table public.jogos
  add column if not exists fim_prorrogado_em timestamptz;
