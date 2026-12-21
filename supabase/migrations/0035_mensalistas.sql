-- Etapa 35: Suporte a Mensalistas vs. Avulsos por grupo e controle de mensalidades

-- 1. Tipo de cobrança do membro no grupo ('avulso' ou 'mensalista')
alter table membros
  add column if not exists tipo_cobranca text not null default 'avulso'
  check (tipo_cobranca in ('avulso', 'mensalista'));

create index if not exists idx_membros_grupo_tipo_cobranca
  on membros (grupo_id, tipo_cobranca, status);

-- 2. Inscrições: registra se a entrada foi como mensalista ou avulso, e aceita forma 'mensalidade' / status 'mensalista'
alter table inscricoes
  add column if not exists tipo_cobranca_aplicada text not null default 'avulso'
  check (tipo_cobranca_aplicada in ('avulso', 'mensalista'));

alter table inscricoes
  drop constraint if exists inscricoes_forma_pagamento_check;

alter table inscricoes
  add constraint inscricoes_forma_pagamento_check check (
    forma_pagamento in ('pix', 'dinheiro', 'cartao', 'mensalidade')
  );

alter table inscricoes
  drop constraint if exists inscricoes_status_pagamento_check;

alter table inscricoes
  add constraint inscricoes_status_pagamento_check check (
    status_pagamento in ('pendente', 'pago', 'local', 'contestado', 'mensalista')
  );

-- 3. Tabela de mensalidades por grupo, membro e competência (ano/mês)
create table if not exists mensalidades_membros (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos(id) on delete cascade,
  membro_id uuid not null references membros(id) on delete cascade,
  ano smallint not null check (ano >= 2020 and ano <= 2100),
  mes smallint not null check (mes >= 1 and mes <= 12),
  valor numeric(10, 2) not null check (valor >= 0),
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'isento')),
  forma_pagamento text check (forma_pagamento in ('pix', 'dinheiro', 'cartao')),
  codigo_transacao text,
  comprovante_path text,
  observacao text,
  pago_em timestamptz,
  registrado_por uuid references usuarios(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (grupo_id, membro_id, ano, mes)
);

alter table mensalidades_membros enable row level security;

create index if not exists idx_mensalidades_grupo_periodo
  on mensalidades_membros (grupo_id, ano desc, mes desc, status);

create index if not exists idx_mensalidades_membro_periodo
  on mensalidades_membros (membro_id, ano desc, mes desc);

-- 4. Atualiza a função inscrever() para aceitar 'mensalidade' (status 'mensalista', sem prazo de remoção)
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
  v_suplentes_elegiveis integer := 0;
  v_tem_advertencia boolean := false;
  v_tipo text;
  v_ordem integer;
  v_status_pag text;
  v_tipo_cobranca_aplicada text := 'avulso';
  v_inscricao_id uuid;
  v_fechou boolean := false;
begin
  if p_forma_pagamento not in ('pix', 'dinheiro', 'cartao', 'mensalidade') then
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
    return jsonb_build_object('ok', false, 'erro', 'lista_lotada', 'codigo', '409');
  end if;

  select count(*) into v_titulares
  from inscricoes
  where jogo_id = p_jogo_id
    and situacao = 'ativa'
    and tipo = 'titular';

  select exists(
    select 1
    from advertencias
    where membro_id = p_membro_id
      and ativa = true
  ) into v_tem_advertencia;

  if not p_apos_prazo_pagamento and v_tem_advertencia and v_titulares < v_max_titulares then
    select count(*) into v_suplentes_elegiveis
    from inscricoes
    where jogo_id = p_jogo_id
      and situacao = 'ativa'
      and tipo = 'suplente'
      and com_advertencia = false;

    if v_suplentes_elegiveis > 0 then
      v_tipo := 'suplente';
    else
      v_tipo := 'titular';
    end if;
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

  if p_forma_pagamento = 'mensalidade' then
    v_status_pag := 'mensalista';
    v_tipo_cobranca_aplicada := 'mensalista';
  elsif p_forma_pagamento in ('dinheiro', 'cartao') then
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
    tipo_cobranca_aplicada,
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
    v_tipo_cobranca_aplicada,
    case when v_tipo = 'titular' and p_forma_pagamento <> 'mensalidade' then p_prazo_pagamento else null end,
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
    update jogos
    set status = 'fechado',
        fechado_manual = false
    where id = p_jogo_id;
    v_fechou := true;
  end if;

  return jsonb_build_object(
    'ok', true,
    'inscricao_id', v_inscricao_id,
    'tipo', v_tipo,
    'ordem', v_ordem,
    'posicao', v_membro.posicao,
    'status_pagamento', v_status_pag,
    'tipo_cobranca_aplicada', v_tipo_cobranca_aplicada,
    'lista_fechou', v_fechou
  );
end;
$$;
