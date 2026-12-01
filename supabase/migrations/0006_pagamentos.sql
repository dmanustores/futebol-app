-- Etapa 5: Tabela de pagamentos e bucket privado para comprovantes

create table if not exists pagamentos (
  id uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null references inscricoes(id) on delete cascade,
  valor numeric(10, 2) not null,
  codigo_transacao text not null,
  data_hora_pix timestamptz not null,
  comprovante_path text,
  contestado boolean not null default false,
  motivo_contestacao text,
  estornado boolean not null default false,
  motivo_estorno text,
  enviado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now()
);

alter table pagamentos enable row level security;

create index if not exists idx_pagamentos_inscricao_criado
  on pagamentos (inscricao_id, criado_em desc);

create index if not exists idx_pagamentos_comprovante_ativo
  on pagamentos (comprovante_path)
  where comprovante_path is not null;

-- Bucket privado para comprovantes (JPG, PNG e PDF até 2 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'comprovantes',
  'comprovantes',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do nothing;
