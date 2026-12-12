-- Etapa 31: Convidados respeitam formas_pagamento_aceitas do grupo (Pix ou No local)

create or replace function inscrever_convidado(
  p_jogo_id uuid,
  p_convidado_por_membro_id uuid,
  p_convidado_nome text,
  p_posicao text,
  p_limite_por_membro integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jogo jogos%rowtype;
  v_grupo_config jsonb;
  v_qtd_times integer := 3;
  v_linha_por_time integer := 4;
  v_vagas_suplentes integer := 5;
  v_max_titulares integer := 15;
  v_max_inscritos integer := 20;
  v_formas jsonb;
  v_forma_pagamento text := 'pix';
  v_status_pagamento text := 'pendente';
  v_primeira_forma text;
  v_membro membros%rowtype;
  v_nome_limpo text;
  v_total_ativos integer;
  v_suplentes_ativos integer;
  v_convidados_do_membro integer;
  v_ordem integer;
  v_inscricao_id uuid;
  v_fechou boolean := false;
begin
  v_nome_limpo := trim(coalesce(p_convidado_nome, ''));
  if length(v_nome_limpo) < 2 or length(v_nome_limpo) > 60 then
    return jsonb_build_object('ok', false, 'erro', 'nome_convidado_invalido', 'codigo', '400');
  end if;

  if p_posicao not in ('linha', 'goleiro') then
    return jsonb_build_object('ok', false, 'erro', 'posicao_invalida', 'codigo', '400');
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
    if (v_grupo_config->>'quantidade_times') ~ '^\d+$' then
      v_qtd_times := (v_grupo_config->>'quantidade_times')::integer;
      if v_qtd_times < 2 or v_qtd_times > 4 then
        v_qtd_times := 3;
      end if;
    end if;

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

    v_formas := v_grupo_config->'formas_pagamento_aceitas';
    if jsonb_typeof(v_formas) = 'array' and jsonb_array_length(v_formas) > 0 then
      if not (v_formas ? 'pix') then
        v_primeira_forma := v_formas->>0;
        if v_primeira_forma in ('dinheiro', 'cartao') then
          v_forma_pagamento := v_primeira_forma;
          v_status_pagamento := 'local';
        else
          v_forma_pagamento := 'dinheiro';
          v_status_pagamento := 'local';
        end if;
      end if;
    end if;
  end if;

  v_max_titulares := v_qtd_times * (v_linha_por_time + 1);
  v_max_inscritos := v_max_titulares + v_vagas_suplentes;

  select * into v_membro
  from membros
  where id = p_convidado_por_membro_id
    and grupo_id = v_jogo.grupo_id
    and status = 'ativo';

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'membro_nao_ativo', 'codigo', '403');
  end if;

  if p_limite_por_membro is not null then
    select count(*) into v_convidados_do_membro
    from inscricoes
    where jogo_id = p_jogo_id
      and situacao = 'ativa'
      and eh_convidado = true
      and convidado_por_membro_id = p_convidado_por_membro_id;

    if v_convidados_do_membro >= p_limite_por_membro then
      return jsonb_build_object('ok', false, 'erro', 'limite_convidados_atingido', 'codigo', '409');
    end if;
  end if;

  select count(*) into v_total_ativos
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa';

  if v_total_ativos >= v_max_inscritos then
    update jogos set status = 'fechado' where id = p_jogo_id and status = 'aberto';
    return jsonb_build_object('ok', false, 'erro', 'lista_lotada', 'codigo', '409');
  end if;

  select count(*) into v_suplentes_ativos
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = 'suplente';

  if v_suplentes_ativos >= v_vagas_suplentes then
    return jsonb_build_object('ok', false, 'erro', 'suplentes_lotados', 'codigo', '409');
  end if;

  select coalesce(max(ordem), 0) + 1 into v_ordem
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = 'suplente';

  insert into inscricoes (
    jogo_id,
    membro_id,
    eh_convidado,
    convidado_nome,
    convidado_por_membro_id,
    convidado_estrelas,
    tipo,
    ordem,
    posicao,
    situacao,
    forma_pagamento,
    status_pagamento,
    prazo_pagamento
  ) values (
    p_jogo_id,
    null,
    true,
    v_nome_limpo,
    p_convidado_por_membro_id,
    null,
    'suplente',
    v_ordem,
    p_posicao,
    'ativa',
    v_forma_pagamento,
    v_status_pagamento,
    null
  )
  returning id into v_inscricao_id;

  if v_total_ativos + 1 >= v_max_inscritos then
    update jogos set status = 'fechado' where id = p_jogo_id and status = 'aberto';
    v_fechou := true;
  end if;

  return jsonb_build_object(
    'ok', true,
    'inscricao_id', v_inscricao_id,
    'tipo', 'suplente',
    'ordem', v_ordem,
    'posicao', p_posicao,
    'convidado_nome', v_nome_limpo,
    'forma_pagamento', v_forma_pagamento,
    'status_pagamento', v_status_pagamento,
    'lista_fechou', v_fechou
  );
end;
$$;
