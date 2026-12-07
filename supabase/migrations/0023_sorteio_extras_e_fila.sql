-- Etapa 23: Controle de cota extra (+2) de sorteios automáticos por jogo
-- e proteção da fila de suplentes após as 16:00 em inscrever().

alter table jogos
  add column if not exists sorteios_auto_extras_liberados boolean not null default false;

-- Atualiza inscrever() adicionando p_apos_prazo_pagamento (default false para compatibilidade).
-- Após o prazo de pagamento (16:00), novos inscritos não furam a fila se houver suplentes elegíveis aguardando.
create or replace function inscrever(
  p_jogo_id uuid,
  p_membro_id uuid,
  p_forma_pagamento text,
  p_prazo_pagamento timestamptz default null,
  p_apos_prazo_pagamento boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jogo jogos%rowtype;
  v_grupo_config jsonb;
  v_linha_por_time integer := 4;
  v_vagas_suplentes integer := 5;
  v_max_titulares integer := 15;
  v_max_inscritos integer := 20;
  v_membro membros%rowtype;
  v_ja_ativo integer;
  v_total_ativos integer;
  v_titulares integer;
  v_suplentes integer;
  v_suplentes_elegiveis integer := 0;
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

  select config into v_grupo_config
  from grupos
  where id = v_jogo.grupo_id;

  if v_grupo_config is not null then
    if (v_grupo_config->>'jogadores_linha_por_time') ~ '^\d+$' then
      v_linha_por_time := (v_grupo_config->>'jogadores_linha_por_time')::integer;
      if v_linha_por_time < 3 or v_linha_por_time > 10 then
        v_linha_por_time := 4;
      end if;
    end if;

    if (v_grupo_config->>'vagas_suplentes') ~ '^\d+$' then
      v_vagas_suplentes := (v_grupo_config->>'vagas_suplentes')::integer;
      if v_vagas_suplentes < 0 or v_vagas_suplentes > 15 then
        v_vagas_suplentes := 5;
      end if;
    end if;
  end if;

  v_max_titulares := 3 * (v_linha_por_time + 1);
  v_max_inscritos := v_max_titulares + v_vagas_suplentes;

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

  if v_total_ativos >= v_max_inscritos then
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

  if p_apos_prazo_pagamento then
    select count(*) into v_suplentes_elegiveis
    from inscricoes
    where jogo_id = p_jogo_id
      and situacao = 'ativa'
      and tipo = 'suplente'
      and not (prazo_pagamento is not null and status_pagamento = 'pendente');
  end if;

  if v_tem_advertencia then
    v_tipo := 'suplente';
  elsif p_apos_prazo_pagamento and v_suplentes_elegiveis > 0 then
    v_tipo := 'suplente';
  elsif v_titulares < v_max_titulares then
    v_tipo := 'titular';
  else
    v_tipo := 'suplente';
  end if;

  if v_tipo = 'suplente' then
    select count(*) into v_suplentes
    from inscricoes
    where jogo_id = p_jogo_id
      and situacao = 'ativa'
      and tipo = 'suplente';

    if v_suplentes >= v_vagas_suplentes then
      return jsonb_build_object('ok', false, 'erro', 'suplentes_lotados', 'codigo', '409');
    end if;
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

  if v_total_ativos + 1 >= v_max_inscritos then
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

-- Garante que eventual chamada com 4 argumentos delegue para a versão de 5 argumentos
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
begin
  return inscrever(
    p_jogo_id,
    p_membro_id,
    p_forma_pagamento,
    p_prazo_pagamento,
    false
  );
end;
$$;
