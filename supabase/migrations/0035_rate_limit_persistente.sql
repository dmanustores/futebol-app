-- Etapa 35: Rate limiting persistente no Postgres para rotas críticas
-- (cadastro, login, IA de comprovantes/resumos e feedback) em ambiente serverless.

create table if not exists public.rate_limits (
  chave text primary key,
  contagem integer not null default 1,
  janela_inicio timestamptz not null default now(),
  expira_em timestamptz not null
);

create index if not exists idx_rate_limits_expira_em
  on public.rate_limits (expira_em);

-- Sem políticas públicas: acesso exclusivo via service_role / RPC SECURITY DEFINER.
alter table public.rate_limits enable row level security;

create or replace function public.consumir_rate_limit(
  p_chave text,
  p_max integer,
  p_janela_ms integer
)
returns table (
  permitido boolean,
  restante integer,
  tentar_em_segundos integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agora timestamptz := now();
  v_janela interval := (greatest(p_janela_ms, 1000)::text || ' milliseconds')::interval;
  v_row public.rate_limits%rowtype;
begin
  insert into public.rate_limits as rl (chave, contagem, janela_inicio, expira_em)
  values (p_chave, 1, v_agora, v_agora + v_janela)
  on conflict (chave) do update
    set
      contagem = case
        when rl.expira_em <= v_agora then 1
        else rl.contagem + 1
      end,
      janela_inicio = case
        when rl.expira_em <= v_agora then v_agora
        else rl.janela_inicio
      end,
      expira_em = case
        when rl.expira_em <= v_agora then v_agora + v_janela
        else rl.expira_em
      end
  returning * into v_row;

  if v_row.contagem > p_max then
    return query select
      false,
      0,
      greatest(1, ceil(extract(epoch from (v_row.expira_em - v_agora)))::integer);
  else
    return query select
      true,
      greatest(0, p_max - v_row.contagem),
      0;
  end if;
end;
$$;

revoke all on function public.consumir_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consumir_rate_limit(text, integer, integer) to service_role;
