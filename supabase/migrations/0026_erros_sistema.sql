-- Etapa 26: Radar de erros automáticos do sistema (deduplicados por assinatura)

create table if not exists erros_sistema (
  id uuid primary key default gen_random_uuid(),
  assinatura text not null,
  origem text not null check (origem in ('api_500', 'react_render', 'client_js', 'client_fetch')),
  nivel text not null default 'erro' check (nivel in ('erro', 'fatal')),
  codigo text,
  mensagem text not null check (char_length(trim(mensagem)) between 1 and 1000),
  detalhe_tecnico text,
  rota text,
  rotas_recentes text[] not null default '{}',
  metodo_http text,
  ultimo_usuario_id uuid references usuarios(id) on delete set null,
  ultimo_grupo_id uuid references grupos(id) on delete set null,
  user_agent text,
  viewport text,
  pwa boolean,
  ocorrencias integer not null default 1 check (ocorrencias >= 1),
  status text not null default 'novo' check (status in ('novo', 'em_analise', 'resolvido', 'ignorado')),
  nota_interna text,
  primeiro_visto_em timestamptz not null default now(),
  ultimo_visto_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table erros_sistema enable row level security;

-- Garante que um erro em aberto ('novo', 'em_analise' ou 'ignorado') seja agrupado na mesma linha.
-- Se for marcado como 'resolvido' e voltar a ocorrer, abre uma nova linha como 'novo' para sinalizar regressão.
create unique index if not exists idx_erros_sistema_assinatura_ativa
  on erros_sistema (assinatura)
  where status in ('novo', 'em_analise', 'ignorado');

create index if not exists idx_erros_sistema_status_ultimo_visto
  on erros_sistema (status, ultimo_visto_em desc);

create index if not exists idx_erros_sistema_ultimo_visto
  on erros_sistema (ultimo_visto_em desc);

-- Upsert atômico para agrupar ocorrências concorrentes sem condição de corrida.
create or replace function registrar_erro_sistema(
  p_assinatura text,
  p_origem text,
  p_nivel text default 'erro',
  p_codigo text default null,
  p_mensagem text default 'erro_desconhecido',
  p_detalhe_tecnico text default null,
  p_rota text default null,
  p_rotas_recentes text[] default '{}',
  p_metodo_http text default null,
  p_ultimo_usuario_id uuid default null,
  p_ultimo_grupo_id uuid default null,
  p_user_agent text default null,
  p_viewport text default null,
  p_pwa boolean default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_msg text;
begin
  v_msg := left(coalesce(nullif(trim(p_mensagem), ''), 'erro_desconhecido'), 1000);

  insert into erros_sistema (
    assinatura,
    origem,
    nivel,
    codigo,
    mensagem,
    detalhe_tecnico,
    rota,
    rotas_recentes,
    metodo_http,
    ultimo_usuario_id,
    ultimo_grupo_id,
    user_agent,
    viewport,
    pwa,
    ocorrencias,
    status,
    primeiro_visto_em,
    ultimo_visto_em,
    atualizado_em
  ) values (
    p_assinatura,
    p_origem,
    coalesce(p_nivel, 'erro'),
    nullif(left(trim(coalesce(p_codigo, '')), 120), ''),
    v_msg,
    nullif(left(trim(coalesce(p_detalhe_tecnico, '')), 4000), ''),
    nullif(left(trim(coalesce(p_rota, '')), 200), ''),
    coalesce(p_rotas_recentes, '{}'),
    nullif(upper(left(trim(coalesce(p_metodo_http, '')), 16)), ''),
    p_ultimo_usuario_id,
    p_ultimo_grupo_id,
    nullif(left(trim(coalesce(p_user_agent, '')), 300), ''),
    nullif(left(trim(coalesce(p_viewport, '')), 20), ''),
    p_pwa,
    1,
    'novo',
    now(),
    now(),
    now()
  )
  on conflict (assinatura) where status in ('novo', 'em_analise', 'ignorado')
  do update set
    ocorrencias = erros_sistema.ocorrencias + 1,
    nivel = case when erros_sistema.nivel = 'fatal' or excluded.nivel = 'fatal' then 'fatal' else 'erro' end,
    codigo = coalesce(excluded.codigo, erros_sistema.codigo),
    detalhe_tecnico = coalesce(excluded.detalhe_tecnico, erros_sistema.detalhe_tecnico),
    rota = coalesce(excluded.rota, erros_sistema.rota),
    rotas_recentes = case
      when coalesce(array_length(excluded.rotas_recentes, 1), 0) > 0 then excluded.rotas_recentes
      else erros_sistema.rotas_recentes
    end,
    metodo_http = coalesce(excluded.metodo_http, erros_sistema.metodo_http),
    ultimo_usuario_id = coalesce(excluded.ultimo_usuario_id, erros_sistema.ultimo_usuario_id),
    ultimo_grupo_id = coalesce(excluded.ultimo_grupo_id, erros_sistema.ultimo_grupo_id),
    user_agent = coalesce(excluded.user_agent, erros_sistema.user_agent),
    viewport = coalesce(excluded.viewport, erros_sistema.viewport),
    pwa = coalesce(excluded.pwa, erros_sistema.pwa),
    ultimo_visto_em = now(),
    atualizado_em = now()
  returning id into v_id;

  return v_id;
end;
$$;
