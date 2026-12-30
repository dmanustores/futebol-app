-- Etapa 40: Estrutura de planos (Basic / Pro), Trial de 15 dias, carência de 3 dias, cortesia e histórico de assinaturas

alter table if exists public.grupos
  add column if not exists plano text not null default 'pro'
    check (plano in ('free', 'basic', 'pro')),
  add column if not exists plano_status text not null default 'trial'
    check (plano_status in ('trial', 'ativo', 'carencia', 'bloqueado', 'cortesia')),
  add column if not exists trial_ate timestamptz,
  add column if not exists plano_valido_ate timestamptz,
  add column if not exists assinatura_aceite_em timestamptz,
  add column if not exists assinatura_aceite_por uuid references public.usuarios(id) on delete set null,
  add column if not exists assinatura_aceite_versao text;

-- Grupos já existentes antes da implantação dos planos permanecem em PRO cortesia (sem cobrança automática)
update public.grupos
set
  plano = 'pro',
  plano_status = 'cortesia',
  trial_ate = null,
  plano_valido_ate = null
where trial_ate is null
  and plano_valido_ate is null
  and plano_status = 'trial';

create table if not exists public.assinaturas_pagamentos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  usuario_id uuid references public.usuarios(id) on delete set null,
  plano text not null check (plano in ('basic', 'pro')),
  origem text not null default 'mercadopago'
    check (origem in ('mercadopago', 'manual_superadmin')),
  mp_payment_id text unique,
  external_reference text unique,
  idempotency_key text unique,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled', 'refunded')),
  valor numeric(10, 2) not null check (valor >= 0),
  dias_concedidos integer not null default 30 check (dias_concedidos > 0),
  aceite_termos_em timestamptz,
  versao_termo text,
  qr_code text,
  qr_code_base64 text,
  ticket_url text,
  expira_em timestamptz,
  aprovado_em timestamptz,
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.assinaturas_pagamentos enable row level security;

create index if not exists idx_assinaturas_pagamentos_grupo_status
  on public.assinaturas_pagamentos (grupo_id, status, criado_em desc);

create index if not exists idx_grupos_plano_status_validade
  on public.grupos (plano_status, plano_valido_ate, trial_ate);
