-- Etapa 17: Base permanente de estatísticas individuais por rodada e campos de perfil para ranking
-- Preserva histórico esportivo agregado após a limpeza de 90 dias da tabela jogos.

create table if not exists estatisticas_rodada (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  membro_id uuid not null references membros(id) on delete cascade,
  data_jogo date not null,
  papel text not null check (papel in ('linha', 'goleiro')),
  partidas integer not null default 0 check (partidas >= 0),
  vitorias integer not null default 0 check (vitorias >= 0),
  empates integer not null default 0 check (empates >= 0),
  derrotas integer not null default 0 check (derrotas >= 0),
  gols integer not null default 0 check (gols >= 0),
  assistencias integer not null default 0 check (assistencias >= 0),
  gols_sofridos integer not null default 0 check (gols_sofridos >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (membro_id, data_jogo)
);

alter table estatisticas_rodada enable row level security;

create index if not exists idx_estatisticas_rodada_grupo_data
  on estatisticas_rodada (grupo_id, data_jogo desc);

create index if not exists idx_estatisticas_rodada_membro_data
  on estatisticas_rodada (membro_id, data_jogo desc);

-- Campos de perfil/privacidade para Ranking e Perfil v2
alter table membros
  add column if not exists mostrar_no_ranking boolean not null default true;

alter table membros
  add column if not exists numero_camisa smallint check (numero_camisa between 1 and 99);
