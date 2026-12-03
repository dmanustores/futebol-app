-- Etapa 13: Controle explícito de encerramento e reabertura das partidas do dia
alter table jogos
  add column if not exists partidas_encerradas_em timestamptz default null;
