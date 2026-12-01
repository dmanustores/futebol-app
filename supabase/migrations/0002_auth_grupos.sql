-- Etapa 1: Autenticação, membros, sessões, limite de tentativas e logs

create table if not exists usuarios (
  id uuid primary key default gen_random_uuid(),
  telefone text not null unique,
  nome text not null,
  email text,
  senha_hash text not null,
  senha_temporaria boolean not null default false,
  status text not null default 'ativo' check (status in ('ativo', 'bloqueado')),
  is_superadmin boolean not null default false,
  aceitou_termo_em timestamptz,
  criado_em timestamptz not null default now()
);

alter table usuarios enable row level security;

create table if not exists membros (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id) on delete cascade,
  grupo_id uuid not null references grupos(id) on delete cascade,
  apelido text not null,
  posicao text not null check (posicao in ('linha', 'goleiro')),
  estrelas smallint check (estrelas between 1 and 5),
  papel_adm boolean not null default false,
  papel_fiscal boolean not null default false,
  status text not null default 'pendente' check (status in ('pendente', 'ativo', 'recusado', 'inativo')),
  criado_em timestamptz not null default now(),
  unique (usuario_id, grupo_id)
);

alter table membros enable row level security;

create index if not exists idx_membros_grupo_status
  on membros (grupo_id, status);

create table if not exists sessoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id) on delete cascade,
  token_hash text not null unique,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);

alter table sessoes enable row level security;

create index if not exists idx_sessoes_usuario
  on sessoes (usuario_id);

create table if not exists login_tentativas (
  id uuid primary key default gen_random_uuid(),
  telefone text not null,
  sucesso boolean not null,
  criado_em timestamptz not null default now()
);

alter table login_tentativas enable row level security;

create index if not exists idx_login_tentativas_telefone_criado
  on login_tentativas (telefone, criado_em desc);

create table if not exists logs (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid references grupos(id) on delete set null,
  usuario_id uuid references usuarios(id) on delete set null,
  acao text not null,
  entidade text not null,
  entidade_id uuid,
  antes jsonb,
  depois jsonb,
  criado_em timestamptz not null default now()
);

alter table logs enable row level security;

create index if not exists idx_logs_grupo_criado
  on logs (grupo_id, criado_em desc);
