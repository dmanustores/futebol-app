-- Etapa 13: Suporte a convidados na fila de suplentes (sempre Pix obrigatório)

alter table inscricoes
  alter column membro_id drop not null;

alter table inscricoes
  add column if not exists eh_convidado boolean not null default false,
  add column if not exists convidado_nome text,
  add column if not exists convidado_por_membro_id uuid references membros(id) on delete set null;

alter table inscricoes
  drop constraint if exists chk_inscricoes_membro_ou_convidado;

alter table inscricoes
  add constraint chk_inscricoes_membro_ou_convidado check (
    (eh_convidado = false and membro_id is not null and convidado_nome is null)
    or
    (
      eh_convidado = true
      and membro_id is null
      and convidado_nome is not null
      and length(trim(convidado_nome)) >= 2
      and convidado_por_membro_id is not null
    )
  );

drop index if exists idx_inscricoes_jogo_membro_ativa;

create unique index idx_inscricoes_jogo_membro_ativa
  on inscricoes (jogo_id, membro_id)
  where situacao = 'ativa' and membro_id is not null;

create index if not exists idx_inscricoes_jogo_convidado_por
  on inscricoes (jogo_id, convidado_por_membro_id)
  where situacao = 'ativa' and eh_convidado = true;

-- Função transacional para adicionar um convidado na fila de suplentes com trava no jogo.
-- Convidados entram sempre como suplentes, com Pix obrigatório (sem opção de pagamento no local).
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

  if v_total_ativos >= 20 then
    update jogos set status = 'fechado' where id = p_jogo_id and status = 'aberto';
    return jsonb_build_object('ok', false, 'erro', 'lista_lotada', 'codigo', '409');
  end if;

  select count(*) into v_suplentes_ativos
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = 'suplente';

  if v_suplentes_ativos >= 5 then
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
    'suplente',
    v_ordem,
    p_posicao,
    'ativa',
    'pix',
    'pendente',
    null
  )
  returning id into v_inscricao_id;

  if v_total_ativos + 1 >= 20 then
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
