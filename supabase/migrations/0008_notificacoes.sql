-- Etapa 8: Mural de avisos e assinaturas Web Push (VAPID)

create table if not exists avisos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  tipo text not null,
  texto text not null,
  criado_em timestamptz not null default now()
);

alter table avisos enable row level security;

create index if not exists idx_avisos_grupo_criado
  on avisos (grupo_id, criado_em desc);

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

create index if not exists idx_push_subscriptions_usuario
  on push_subscriptions (usuario_id);
