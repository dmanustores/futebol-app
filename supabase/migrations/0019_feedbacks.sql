-- Etapa 19: Feedback dos jogadores (Peneira FC)

create table if not exists feedbacks (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references usuarios(id) on delete set null,
  grupo_id uuid references grupos(id) on delete set null,
  tipo text not null check (tipo in ('bug', 'sugestao', 'duvida')),
  mensagem text not null check (char_length(trim(mensagem)) between 5 and 1000),
  rota text,
  rotas_recentes text[] not null default '{}',
  user_agent text,
  viewport text,
  pwa boolean,
  status text not null default 'novo' check (status in ('novo', 'em_analise', 'resolvido')),
  nota_interna text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table feedbacks enable row level security;

create index if not exists idx_feedbacks_status_criado
  on feedbacks (status, criado_em desc);

create index if not exists idx_feedbacks_usuario_criado
  on feedbacks (usuario_id, criado_em desc);
