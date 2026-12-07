-- Etapa 24: Suporte a pagamento Pix conjunto (um único comprovante para 2+ vagas titulares)
-- e etiqueta de ressalva para conferência do ADM no Financeiro.

create table if not exists pagamentos_pix_lotes (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references jogos(id) on delete cascade,
  codigo_transacao text not null,
  valor_comprovante numeric(10, 2) not null,
  quantidade_vagas int not null check (quantidade_vagas >= 2),
  enviado_por uuid not null references usuarios(id),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create unique index if not exists idx_pagamentos_pix_lotes_codigo_ativo
  on pagamentos_pix_lotes (upper(btrim(codigo_transacao)))
  where ativo
    and length(btrim(codigo_transacao)) = 32;

alter table pagamentos
  add column if not exists pix_conjunto_lote_id uuid references pagamentos_pix_lotes(id) on delete set null,
  add column if not exists pix_conjunto_ressalva boolean not null default false;

create index if not exists idx_pagamentos_pix_conjunto_lote
  on pagamentos (pix_conjunto_lote_id)
  where pix_conjunto_lote_id is not null;

-- Mantém unicidade do código E2EID para pagamentos individuais;
-- pagamentos em lote ficam protegidos por idx_pagamentos_pix_lotes_codigo_ativo.
drop index if exists idx_pagamentos_codigo_pix_unico_ativo;
create unique index if not exists idx_pagamentos_codigo_pix_unico_ativo
  on pagamentos (upper(btrim(codigo_transacao)))
  where not contestado
    and not estornado
    and length(btrim(codigo_transacao)) = 32
    and pix_conjunto_lote_id is null;
