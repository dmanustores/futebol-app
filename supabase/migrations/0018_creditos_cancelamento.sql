-- Etapa 18: Cancelamento de partida (ex.: chuva) e créditos para membros

-- 1. Permite status 'cancelado' em jogos e registra motivo/data/autor do cancelamento
alter table jogos
  drop constraint if exists jogos_status_check;

alter table jogos
  add constraint jogos_status_check check (
    status in ('agendado', 'aberto', 'fechado', 'sorteado', 'encerrado', 'arquivado', 'cancelado')
  );

alter table jogos
  add column if not exists motivo_cancelamento text,
  add column if not exists cancelado_em timestamptz,
  add column if not exists cancelado_por uuid references usuarios(id) on delete set null;

-- 2. Tabela de créditos de membros por grupo
create table if not exists creditos_membros (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  membro_id uuid not null references membros(id) on delete cascade,
  valor numeric(10, 2) not null check (valor > 0),
  status text not null default 'disponivel' check (status in ('disponivel', 'utilizado', 'estornado')),
  origem_jogo_id uuid references jogos(id) on delete set null,
  origem_inscricao_id uuid references inscricoes(id) on delete set null,
  utilizado_jogo_id uuid references jogos(id) on delete set null,
  utilizado_inscricao_id uuid references inscricoes(id) on delete set null,
  motivo text not null default 'Cancelamento de partida',
  criado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now(),
  utilizado_em timestamptz
);

alter table creditos_membros enable row level security;

create index if not exists idx_creditos_membros_disponiveis
  on creditos_membros (grupo_id, membro_id, status, criado_em asc);

create index if not exists idx_creditos_membros_grupo_criado
  on creditos_membros (grupo_id, criado_em desc);

-- 3. Vincula inscrição quando paga por abatimento de crédito
alter table inscricoes
  add column if not exists credito_utilizado_id uuid references creditos_membros(id) on delete set null;
