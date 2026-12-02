-- Comunicados globais de novidades / atualizações (disparados manualmente pelo Superadmin)

create table if not exists comunicados_sistema (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  mensagem text not null,
  versao text,
  ativo boolean not null default true,
  criado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now()
);

alter table comunicados_sistema enable row level security;

create index if not exists idx_comunicados_sistema_ativo_criado
  on comunicados_sistema (ativo, criado_em desc);

create table if not exists comunicados_lidos (
  comunicado_id uuid not null references comunicados_sistema(id) on delete cascade,
  usuario_id uuid not null references usuarios(id) on delete cascade,
  lido_em timestamptz not null default now(),
  primary key (comunicado_id, usuario_id)
);

alter table comunicados_lidos enable row level security;

create index if not exists idx_comunicados_lidos_usuario
  on comunicados_lidos (usuario_id);
