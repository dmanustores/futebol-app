-- Etapa 39: Suporte a Goleiros Fixos (sorteio apenas de jogadores de linha + goleiros fixos nas metas)
-- e modo de apuração do Ranking por rodada ('normal' | 'anulado' | 'apenas_presenca').

alter table public.sorteios
  add column if not exists goleiros_fixos boolean not null default false;

do $$
declare
  v_rec record;
begin
  for v_rec in
    select c.conname as constraint_name
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'sorteio_alocacoes'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%time%'
  loop
    execute format('alter table public.sorteio_alocacoes drop constraint if exists %I', v_rec.constraint_name);
  end loop;
end $$;

alter table public.sorteio_alocacoes
  add constraint sorteio_alocacoes_time_check
  check (time in ('A', 'B', 'C', 'D', 'FIXO'));

alter table public.jogos
  add column if not exists ranking_modo text not null default 'normal'
  check (ranking_modo in ('normal', 'anulado', 'apenas_presenca'));

alter table public.partidas
  add column if not exists goleiro_casa_inscricao_id uuid references public.inscricoes(id) on delete set null,
  add column if not exists goleiro_visitante_inscricao_id uuid references public.inscricoes(id) on delete set null;

create index if not exists idx_partidas_goleiro_casa
  on public.partidas (goleiro_casa_inscricao_id)
  where goleiro_casa_inscricao_id is not null;

create index if not exists idx_partidas_goleiro_visitante
  on public.partidas (goleiro_visitante_inscricao_id)
  where goleiro_visitante_inscricao_id is not null;
