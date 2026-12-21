-- Etapa 36: Credenciais OAuth do Mercado Pago por grupo (multi-tenant)

create table if not exists grupos_mercadopago (
  grupo_id uuid primary key references grupos(id) on delete cascade,
  mp_user_id text not null,
  mp_email text,
  mp_nickname text,
  access_token text not null,
  refresh_token text,
  token_type text,
  scope text,
  expires_at timestamptz,
  conectado_por uuid references usuarios(id) on delete set null,
  conectado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table grupos_mercadopago enable row level security;
