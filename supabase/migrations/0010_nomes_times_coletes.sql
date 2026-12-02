-- Etapa 12: Nomes/cores de coletes atribuídos aos times A, B e C em cada jogo
alter table jogos
  add column if not exists nomes_times jsonb not null default '{}'::jsonb;
