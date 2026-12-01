-- Etapa 11: Controle de partidas ao vivo, placares e eventos (gols e assistências)

create table if not exists partidas (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references jogos(id) on delete cascade,
  numero integer not null,
  time_casa text not null check (time_casa in ('A', 'B', 'C')),
  time_visitante text not null check (time_visitante in ('A', 'B', 'C')),
  time_defensor text check (time_defensor in ('A', 'B', 'C')),
  gols_casa integer not null default 0 check (gols_casa >= 0),
  gols_visitante integer not null default 0 check (gols_visitante >= 0),
  status text not null default 'em_andamento' check (
    status in ('em_andamento', 'pausada', 'encerrada')
  ),
  duracao_segundos integer not null default 600,
  limite_gols integer check (limite_gols is null or limite_gols > 0),
  segundos_acumulados integer not null default 0,
  iniciada_em timestamptz not null default now(),
  retomada_em timestamptz default now(),
  encerrada_em timestamptz,
  vencedor text check (vencedor in ('A', 'B', 'C', 'empate')),
  proximo_fora text check (proximo_fora in ('A', 'B', 'C')),
  criado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (jogo_id, numero),
  check (time_casa <> time_visitante)
);

alter table partidas enable row level security;

create index if not exists idx_partidas_jogo_numero
  on partidas (jogo_id, numero asc);

create table if not exists partida_eventos (
  id uuid primary key default gen_random_uuid(),
  partida_id uuid not null references partidas(id) on delete cascade,
  tipo text not null check (tipo in ('gol', 'gol_contra')),
  time_beneficiado text not null check (time_beneficiado in ('A', 'B', 'C')),
  autor_inscricao_id uuid references inscricoes(id) on delete set null,
  assistencia_inscricao_id uuid references inscricoes(id) on delete set null,
  segundo_partida integer not null default 0,
  criado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now()
);

alter table partida_eventos enable row level security;

create index if not exists idx_partida_eventos_partida_criado
  on partida_eventos (partida_id, criado_em asc);
