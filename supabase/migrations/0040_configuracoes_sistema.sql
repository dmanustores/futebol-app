-- Configurações globais do sistema gerenciadas exclusivamente pelo Superadmin

create table if not exists public.configuracoes_sistema (
  chave text primary key,
  valor text not null,
  atualizado_por uuid references public.usuarios(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

-- RLS habilitada sem políticas públicas: apenas service_role (Next.js server e bot) acessa.
alter table public.configuracoes_sistema enable row level security;
