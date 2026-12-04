-- Etapa 15: Registro atômico de eventos de partida (gols) com trava FOR UPDATE e idempotência.
-- Evita perda de atualização no placar (lost update) e eventos duplicados em cliques simultâneos.

alter table partida_eventos
  add column if not exists idempotency_key text;

create unique index if not exists idx_partida_eventos_idempotency
  on partida_eventos (partida_id, idempotency_key)
  where idempotency_key is not null;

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

  if p_time_beneficiado not in ('A', 'B', 'C') then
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
