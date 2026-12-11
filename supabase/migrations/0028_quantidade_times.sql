-- Etapa 28: Suporte a 2, 3 ou 4 times por grupo (A, B, C, D).
-- 1) Expande CHECK constraints de sorteio_alocacoes, partidas e partida_eventos para aceitar Time 'D'.
-- 2) Atualiza inscrever(), inscrever_convidado() e registrar_evento_partida() para ler quantidade_times (2..4, padrão 3).

do $$
declare
  v_rec record;
begin
  -- Remove CHECK constraints antigas ligadas a colunas de time/vencedor nas tabelas afetadas
  for v_rec in
    select
      c.conname as constraint_name,
      t.relname as table_name
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and c.contype = 'c'
      and t.relname in ('sorteio_alocacoes', 'partidas', 'partida_eventos')
      and (
        pg_get_constraintdef(c.oid) ilike '%''A''%'
        and pg_get_constraintdef(c.oid) ilike '%''B''%'
        and pg_get_constraintdef(c.oid) ilike '%''C''%'
      )
  loop
    execute format('alter table public.%I drop constraint if exists %I', v_rec.table_name, v_rec.constraint_name);
  end loop;
end $$;

alter table public.sorteio_alocacoes
  add constraint sorteio_alocacoes_time_check
  check (time in ('A', 'B', 'C', 'D'));

alter table public.partidas
  add constraint partidas_time_casa_check
  check (time_casa in ('A', 'B', 'C', 'D')),
  add constraint partidas_time_visitante_check
  check (time_visitante in ('A', 'B', 'C', 'D')),
  add constraint partidas_time_defensor_check
  check (time_defensor is null or time_defensor in ('A', 'B', 'C', 'D')),
  add constraint partidas_vencedor_check
  check (vencedor is null or vencedor in ('A', 'B', 'C', 'D', 'empate')),
  add constraint partidas_proximo_fora_check
  check (proximo_fora is null or proximo_fora in ('A', 'B', 'C', 'D'));

alter table public.partida_eventos
  add constraint partida_eventos_time_beneficiado_check
  check (time_beneficiado in ('A', 'B', 'C', 'D'));

-- Atualiza inscrever() para calcular v_max_titulares := v_qtd_times * (v_linha_por_time + 1)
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
  v_grupo_config jsonb;
  v_qtd_times integer := 3;
  v_linha_por_time integer := 4;
  v_vagas_suplentes integer := 5;
  v_max_titulares integer := 15;
  v_max_inscritos integer := 20;
  v_membro membros%rowtype;
  v_ja_ativo integer;
  v_total_ativos integer;
  v_titulares integer;
  v_suplentes integer;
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
  end if;

  v_max_titulares := v_qtd_times * (v_linha_por_time + 1);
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

  if v_tem_advertencia then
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

-- Atualiza inscrever_convidado() para respeitar quantidade_times configurada em grupos.config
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
    'pix',
    'pendente',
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
    'status_pagamento', 'pendente',
    'lista_fechou', v_fechou
  );
end;
$$;

-- Atualiza registrar_evento_partida() para aceitar Time 'D'
create or replace function registrar_evento_partida(
  p_partida_id uuid,
  p_tipo text,
  p_time_beneficiado text,
  p_autor_inscricao_id uuid default null,
  p_assistencia_inscricao_id uuid default null,
  p_segundo_partida integer default 0,
  p_criado_por uuid default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_partida partidas%rowtype;
  v_evento partida_eventos%rowtype;
  v_novos_gols_casa integer;
  v_novos_gols_vis integer;
  v_atingiu_limite boolean;
  v_vencedor text;
  v_proximo_fora text;
begin
  if p_tipo not in ('gol', 'gol_contra') then
    return jsonb_build_object('ok', false, 'erro', 'tipo_invalido', 'codigo', '400');
  end if;

  if p_time_beneficiado not in ('A', 'B', 'C', 'D') then
    return jsonb_build_object('ok', false, 'erro', 'time_invalido', 'codigo', '400');
  end if;

  -- Trava exclusiva na linha da partida durante toda a transação
  select * into v_partida
  from partidas
  where id = p_partida_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'partida_nao_encontrada', 'codigo', '404');
  end if;

  if p_time_beneficiado <> v_partida.time_casa and p_time_beneficiado <> v_partida.time_visitante then
    return jsonb_build_object('ok', false, 'erro', 'time_invalido', 'codigo', '400');
  end if;

  -- Se a chave de idempotência já foi processada para esta partida, retorna o evento existente sem duplicar
  if p_idempotency_key is not null and length(btrim(p_idempotency_key)) > 0 then
    select * into v_evento
    from partida_eventos
    where partida_id = p_partida_id
      and idempotency_key = btrim(p_idempotency_key)
    limit 1;

    if found then
      return jsonb_build_object(
        'ok', true,
        'duplicado', true,
        'evento', to_jsonb(v_evento),
        'gols_casa', v_partida.gols_casa,
        'gols_visitante', v_partida.gols_visitante,
        'atingiu_limite_gols', false
      );
    end if;
  end if;

  if v_partida.status = 'encerrada' then
    return jsonb_build_object('ok', false, 'erro', 'ja_encerrada', 'codigo', '409');
  end if;

  insert into partida_eventos (
    partida_id,
    tipo,
    time_beneficiado,
    autor_inscricao_id,
    assistencia_inscricao_id,
    segundo_partida,
    criado_por,
    idempotency_key
  )
  values (
    p_partida_id,
    p_tipo,
    p_time_beneficiado,
    p_autor_inscricao_id,
    p_assistencia_inscricao_id,
    greatest(0, coalesce(p_segundo_partida, 0)),
    p_criado_por,
    nullif(btrim(coalesce(p_idempotency_key, '')), '')
  )
  returning * into v_evento;

  v_novos_gols_casa := v_partida.gols_casa + case when p_time_beneficiado = v_partida.time_casa then 1 else 0 end;
  v_novos_gols_vis := v_partida.gols_visitante + case when p_time_beneficiado = v_partida.time_visitante then 1 else 0 end;

  v_atingiu_limite := v_partida.limite_gols is not null
    and (v_novos_gols_casa >= v_partida.limite_gols or v_novos_gols_vis >= v_partida.limite_gols);

  if v_atingiu_limite then
    if v_novos_gols_casa > v_novos_gols_vis then
      v_vencedor := v_partida.time_casa;
      v_proximo_fora := v_partida.time_visitante;
    elsif v_novos_gols_vis > v_novos_gols_casa then
      v_vencedor := v_partida.time_visitante;
      v_proximo_fora := v_partida.time_casa;
    else
      v_vencedor := 'empate';
      v_proximo_fora := coalesce(v_partida.time_defensor, v_partida.time_casa);
    end if;

    update partidas
    set
      gols_casa = v_novos_gols_casa,
      gols_visitante = v_novos_gols_vis,
      status = 'encerrada',
      segundos_acumulados = greatest(0, coalesce(p_segundo_partida, 0)),
      retomada_em = null,
      encerrada_em = now(),
      vencedor = v_vencedor,
      proximo_fora = v_proximo_fora
    where id = p_partida_id;
  else
    update partidas
    set
      gols_casa = v_novos_gols_casa,
      gols_visitante = v_novos_gols_vis
    where id = p_partida_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'duplicado', false,
    'evento', to_jsonb(v_evento),
    'gols_casa', v_novos_gols_casa,
    'gols_visitante', v_novos_gols_vis,
    'atingiu_limite_gols', v_atingiu_limite
  );
end;
$$;
