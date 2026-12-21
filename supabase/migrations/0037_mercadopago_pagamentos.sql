-- Etapa 37: Cobranças Pix diretas no Mercado Pago, taxas líquidas e vínculo com pagamentos/mensalidades

create table if not exists pagamentos_mp (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  tipo text not null check (tipo in ('inscricao', 'mensalidade')),
  inscricao_id uuid references inscricoes(id) on delete set null,
  inscricoes_ids jsonb not null default '[]'::jsonb,
  mensalidade_id uuid references mensalidades_membros(id) on delete set null,
  membro_id uuid references membros(id) on delete set null,
  usuario_id uuid references usuarios(id) on delete set null,
  ano smallint,
  mes smallint,
  mp_payment_id text unique,
  external_reference text not null unique,
  idempotency_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'refunded')),
  valor_base numeric(10, 2) not null check (valor_base > 0),
  valor_cobrado numeric(10, 2) not null check (valor_cobrado > 0),
  taxa_mp numeric(10, 2) not null default 0,
  valor_liquido numeric(10, 2) not null default 0,
  taxa_modo text not null default 'absorver' check (taxa_modo in ('absorver', 'repassar')),
  qr_code text,
  qr_code_base64 text,
  ticket_url text,
  expira_em timestamptz,
  aprovado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table pagamentos_mp enable row level security;

create index if not exists idx_pagamentos_mp_grupo_status
  on pagamentos_mp (grupo_id, status, criado_em desc);

create index if not exists idx_pagamentos_mp_inscricao
  on pagamentos_mp (inscricao_id)
  where inscricao_id is not null;

alter table pagamentos
  add column if not exists origem text not null default 'manual' check (origem in ('manual', 'mercadopago')),
  add column if not exists pagamento_mp_id uuid references pagamentos_mp(id) on delete set null,
  add column if not exists valor_bruto_mp numeric(10, 2),
  add column if not exists taxa_mp numeric(10, 2) not null default 0,
  add column if not exists valor_liquido_mp numeric(10, 2);

alter table mensalidades_membros
  add column if not exists origem text not null default 'manual' check (origem in ('manual', 'mercadopago')),
  add column if not exists pagamento_mp_id uuid references pagamentos_mp(id) on delete set null,
  add column if not exists valor_bruto_mp numeric(10, 2),
  add column if not exists taxa_mp numeric(10, 2) not null default 0;
