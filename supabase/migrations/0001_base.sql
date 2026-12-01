create table if not exists grupos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  codigo_convite text not null unique,
  fuso text not null default 'America/Sao_Paulo',
  config jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

alter table grupos enable row level security;
