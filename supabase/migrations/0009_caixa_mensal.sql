-- Etapa 9: Controle de caixa mensal (abertura, entradas/saídas e fechamento)

create table if not exists caixa_meses (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  ano smallint not null check (ano >= 2020 and ano <= 2100),
  mes smallint not null check (mes >= 1 and mes <= 12),
  status text not null default 'aberto' check (status in ('aberto', 'fechado')),
  saldo_inicial numeric(10, 2) not null default 0,
  saldo_final numeric(10, 2),
  total_pix_fechamento numeric(10, 2),
  total_entradas_manuais_fechamento numeric(10, 2),
  total_saidas_fechamento numeric(10, 2),
  observacao_abertura text,
  observacao_fechamento text,
  aberto_por uuid references usuarios(id) on delete set null,
  aberto_em timestamptz not null default now(),
  fechado_por uuid references usuarios(id) on delete set null,
  fechado_em timestamptz,
  unique (grupo_id, ano, mes)
);

alter table caixa_meses enable row level security;

create index if not exists idx_caixa_meses_grupo_periodo
  on caixa_meses (grupo_id, ano desc, mes desc);

create table if not exists caixa_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  caixa_mes_id uuid not null references caixa_meses(id) on delete cascade,
  grupo_id uuid not null references grupos(id) on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida')),
  categoria text not null,
  descricao text not null,
  valor numeric(10, 2) not null check (valor > 0),
  data_movimentacao date not null default current_date,
  criado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now()
);

alter table caixa_movimentacoes enable row level security;

create index if not exists idx_caixa_movimentacoes_mes_data
  on caixa_movimentacoes (caixa_mes_id, data_movimentacao desc, criado_em desc);

create index if not exists idx_caixa_movimentacoes_grupo
  on caixa_movimentacoes (grupo_id);
