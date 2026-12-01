-- Etapa 3: Jogos, inscrições e função transacional inscrever() com trava de concorrência

create table if not exists jogos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  data_hora timestamptz not null,
  valor numeric(10, 2) not null default 13.00,
  status text not null default 'agendado' check (
    status in ('agendado', 'aberto', 'fechado', 'sorteado', 'encerrado', 'arquivado')
  ),
  aberto_em timestamptz,
  aberto_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (grupo_id, data_hora)
);

alter table jogos enable row level security;

create index if not exists idx_jogos_grupo_data
  on jogos (grupo_id, data_hora desc);

create table if not exists inscricoes (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references jogos(id) on delete cascade,
  membro_id uuid not null references membros(id) on delete cascade,
  tipo text not null check (tipo in ('titular', 'suplente')),
  ordem integer not null,
  posicao text not null check (posicao in ('linha', 'goleiro')),
  situacao text not null default 'ativa' check (
    situacao in ('ativa', 'cancelada', 'removida_nao_pago', 'removida_adm')
  ),
  forma_pagamento text not null check (
    forma_pagamento in ('pix', 'dinheiro', 'cartao')
  ),
  status_pagamento text not null check (
    status_pagamento in ('pendente', 'pago', 'local', 'contestado')
  ),
  prazo_pagamento timestamptz,
  promovido_em timestamptz,
  presenca text check (presenca in ('presente', 'falta')),
  com_advertencia boolean not null default false,
  criado_em timestamptz not null default now()
);

alter table inscricoes enable row level security;

create unique index if not exists idx_inscricoes_jogo_membro_ativa
  on inscricoes (jogo_id, membro_id)
  where situacao = 'ativa';

create index if not exists idx_inscricoes_jogo_situacao_tipo_ordem
  on inscricoes (jogo_id, situacao, tipo, ordem);

-- Função transacional de inscrição com trava na linha do jogo (SELECT ... FOR UPDATE).
-- Garante que 25 pessoas tentando entrar ao mesmo tempo resultem em no máximo 15 titulares e 5 suplentes.
create or replace function inscrever(
  p_jogo_id uuid,
  p_membro_id uuid,
  p_forma_pagamento text,
  p_prazo_pagamento timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jogo jogos%rowtype;
  v_membro membros%rowtype;
  v_ja_ativo integer;
  v_total_ativos integer;
  v_titulares integer;
  v_tipo text;
  v_ordem integer;
  v_status_pag text;
  v_inscricao_id uuid;
  v_fechou boolean := false;
begin
  if p_forma_pagamento not in ('pix', 'dinheiro', 'cartao') then
    return jsonb_build_object('ok', false, 'erro', 'forma_pagamento_invalida', 'codigo', '400');
  end if;

  -- Trava exclusiva na linha do jogo durante toda a transação
  select * into v_jogo
  from jogos
  where id = p_jogo_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'jogo_nao_encontrado', 'codigo', '404');
  end if;

  if v_jogo.status <> 'aberto' then
    return jsonb_build_object('ok', false, 'erro', 'lista_nao_aberta', 'codigo', '409');
  end if;

  select * into v_membro
  from membros
  where id = p_membro_id
    and grupo_id = v_jogo.grupo_id
    and status = 'ativo';

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'membro_nao_ativo', 'codigo', '403');
  end if;

  select count(*) into v_ja_ativo
  from inscricoes
  where jogo_id = p_jogo_id
    and membro_id = p_membro_id
    and situacao = 'ativa';

  if v_ja_ativo > 0 then
    return jsonb_build_object('ok', false, 'erro', 'ja_inscrito', 'codigo', '409');
  end if;

  select count(*) into v_total_ativos
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa';

  if v_total_ativos >= 20 then
    update jogos set status = 'fechado' where id = p_jogo_id and status = 'aberto';
    return jsonb_build_object('ok', false, 'erro', 'lista_lotada', 'codigo', '409');
  end if;

  select count(*) into v_titulares
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = 'titular';

  if v_titulares < 15 then
    v_tipo := 'titular';
  else
    v_tipo := 'suplente';
  end if;

  select coalesce(max(ordem), 0) + 1 into v_ordem
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = v_tipo;

  if p_forma_pagamento in ('dinheiro', 'cartao') then
    v_status_pag := 'local';
  else
    v_status_pag := 'pendente';
  end if;

  insert into inscricoes (
    jogo_id,
    membro_id,
    tipo,
    ordem,
    posicao,
    situacao,
    forma_pagamento,
    status_pagamento,
    prazo_pagamento
  ) values (
    p_jogo_id,
    p_membro_id,
    v_tipo,
    v_ordem,
    v_membro.posicao,
    'ativa',
    p_forma_pagamento,
    v_status_pag,
    case when v_tipo = 'titular' then p_prazo_pagamento else null end
  )
  returning id into v_inscricao_id;

  if v_total_ativos + 1 >= 20 then
    update jogos set status = 'fechado' where id = p_jogo_id and status = 'aberto';
    v_fechou := true;
  end if;

  return jsonb_build_object(
    'ok', true,
    'inscricao_id', v_inscricao_id,
    'tipo', v_tipo,
    'ordem', v_ordem,
    'posicao', v_membro.posicao,
    'status_pagamento', v_status_pag,
    'lista_fechou', v_fechou
  );
end;
$$;
