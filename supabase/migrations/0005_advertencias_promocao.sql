-- Etapa 4: Tabela de advertências e atualização da função inscrever() para colocar advertidos como suplentes

create table if not exists advertencias (
  id uuid primary key default gen_random_uuid(),
  membro_id uuid not null references membros(id) on delete cascade,
  jogo_id uuid references jogos(id) on delete set null,
  motivo text not null,
  ativa boolean not null default true,
  revogada_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now()
);

alter table advertencias enable row level security;

create index if not exists idx_advertencias_membro_ativa
  on advertencias (membro_id)
  where ativa = true;

-- Atualiza inscrever():
-- Se o membro tiver advertência ativa, entra sempre como suplente (com_advertencia = true)
-- e a advertência é encerrada automaticamente (PRD 5.2 e 5.3).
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
  v_tem_advertencia boolean := false;
  v_tipo text;
  v_ordem integer;
  v_status_pag text;
  v_inscricao_id uuid;
  v_fechou boolean := false;
begin
  if p_forma_pagamento not in ('pix', 'dinheiro', 'cartao') then
    return jsonb_build_object('ok', false, 'erro', 'forma_pagamento_invalida', 'codigo', '400');
  end if;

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

  select exists(
    select 1 from advertencias
    where membro_id = p_membro_id
      and ativa = true
  ) into v_tem_advertencia;

  select count(*) into v_titulares
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = 'titular';

  if v_tem_advertencia then
    v_tipo := 'suplente';
  elsif v_titulares < 15 then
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
    prazo_pagamento,
    com_advertencia
  ) values (
    p_jogo_id,
    p_membro_id,
    v_tipo,
    v_ordem,
    v_membro.posicao,
    'ativa',
    p_forma_pagamento,
    v_status_pag,
    case when v_tipo = 'titular' then p_prazo_pagamento else null end,
    v_tem_advertencia
  )
  returning id into v_inscricao_id;

  if v_tem_advertencia then
    update advertencias
    set ativa = false
    where membro_id = p_membro_id
      and ativa = true;
  end if;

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
    'com_advertencia', v_tem_advertencia,
    'lista_fechou', v_fechou
  );
end;
$$;
