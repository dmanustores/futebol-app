-- Etapa 7: Sorteios e alocações de times (A, B, C)

create table if not exists sorteios (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references jogos(id) on delete cascade,
  versao integer not null default 1,
  tipo text not null check (tipo in ('automatico', 'manual')),
  status text not null default 'rascunho' check (
    status in ('rascunho', 'confirmado', 'desatualizado', 'substituido')
  ),
  permitir_incompleto boolean not null default false,
  indice_repeticao integer not null default 0,
  penalidade_total integer not null default 0,
  justificativa_repeticao text,
  criado_por uuid references usuarios(id) on delete set null,
  confirmado_por uuid references usuarios(id) on delete set null,
  confirmado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (jogo_id, versao)
);

alter table sorteios enable row level security;

create index if not exists idx_sorteios_jogo_versao
  on sorteios (jogo_id, versao desc);

create table if not exists sorteio_alocacoes (
  id uuid primary key default gen_random_uuid(),
  sorteio_id uuid not null references sorteios(id) on delete cascade,
  inscricao_id uuid not null references inscricoes(id) on delete cascade,
  time text not null check (time in ('A', 'B', 'C')),
  papel text not null check (papel in ('goleiro', 'linha')),
  unique (sorteio_id, inscricao_id)
);

alter table sorteio_alocacoes enable row level security;

create index if not exists idx_sorteio_alocacoes_sorteio_time
  on sorteio_alocacoes (sorteio_id, time);
